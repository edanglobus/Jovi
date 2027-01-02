// B40: a route that touches a business must check the caller in that business (ADR 0010).
// Spec: agent-os/specs/2026-12-14-1845-record-checks
import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import * as shared from "@jovi/shared";
import { type ApiError, apiRoutes, defineRoute, type PermissionKey } from "@jovi/shared";
import { Hono } from "hono";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { createLogger } from "../logger";
import { createFakeErrorReporter } from "../monitoring";
import { assertCan, assertMember } from "./auth";
import { type AppEnv, auth, createErrorHandler, mountRoute, requestContext } from "./index";
import type { Caller } from "./token";

const BUSINESS = "0193b6a0-7c00-7000-8000-00000000000a";

const answer = z.object({ secret: z.string() });
const base = {
  method: "get",
  path: "/v1/things",
  tag: "jobs",
  summary: "A thing",
  response: { status: 200, schema: answer },
} as const;
const checked = defineRoute({ ...base, id: "getChecked", access: "job.view_all" });
const member = defineRoute({
  ...base,
  id: "getMember",
  path: "/v1/members-only",
  access: "signed_in",
});
const exempt = defineRoute({
  ...base,
  id: "getExempt",
  path: "/v1/exempt",
  access: "signed_in",
  noBusinessCheck: "It reads only the caller's own row",
});
const open = defineRoute({ ...base, id: "getOpen", path: "/v1/open", access: "job.view_all" });

const verify = async (): Promise<Caller> => ({
  userId: "u1",
  businesses: { [BUSINESS]: ["job.view_all" satisfies PermissionKey] },
});

function setup() {
  const app = new Hono<AppEnv>();
  app.use(requestContext(createLogger("fatal")));
  app.onError(createErrorHandler(createFakeErrorReporter()));
  app.use("/v1/*", auth(verify));
  mountRoute(app, checked, ({ caller }) => {
    assertCan(caller, BUSINESS, "job.view_all");
    return { secret: "s" };
  });
  mountRoute(app, member, ({ caller }) => {
    assertMember(caller, BUSINESS);
    return { secret: "s" };
  });
  mountRoute(app, exempt, () => ({ secret: "s" }));
  mountRoute(app, open, () => ({ secret: "s" }));
  return (path: string) => app.request(path, { headers: { authorization: "Bearer t" } });
}

describe("the runtime guard", () => {
  it("given a signed-in route whose handler never calls assertCan or assertMember, when it is called, then the answer is 500 internal_error and the handler's data is not sent", async () => {
    const response = await setup()("/v1/open");
    expect(response.status).toBe(500);
    const text = await response.text();
    expect((JSON.parse(text) as ApiError).error.code).toBe("internal_error");
    expect(text).not.toContain('"s"');
  });

  it("given a handler that calls assertCan, when it is called, then it answers as before", async () => {
    const response = await setup()("/v1/things");
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ secret: "s" });
  });

  it("given a handler that calls assertMember, when it is called, then it answers as before", async () => {
    expect((await setup()("/v1/members-only")).status).toBe(200);
  });

  it("given a route whose contract has noBusinessCheck, when its handler checks nothing, then it answers as before", async () => {
    expect((await setup()("/v1/exempt")).status).toBe(200);
  });
});

/** Every *.routes.ts file under modules/, with its source. */
function routeFiles(): { file: string; source: string }[] {
  const root = fileURLToPath(new URL("../../modules", import.meta.url));
  return (readdirSync(root, { recursive: true }) as string[])
    .filter((name) => name.endsWith(".routes.ts"))
    .map((name) => ({ file: name, source: readFileSync(`${root}/${name}`, "utf8") }));
}

/** local name -> name exported by @jovi/shared, for `import { a as b } from "@jovi/shared"`. */
function sharedImports(source: string): Map<string, string> {
  const names = new Map<string, string>();
  for (const block of source.matchAll(/import\s*\{([^}]*)\}\s*from\s*"@jovi\/shared"/g)) {
    for (const part of (block[1] ?? "").split(",")) {
      const match = part
        .trim()
        .replace(/^type\s+/, "")
        .match(/^(\w+)(?:\s+as\s+(\w+))?$/);
      if (match) names.set(match[2] ?? match[1] ?? "", match[1] ?? "");
    }
  }
  return names;
}

/** Each mountRoute(app, route, handler) call: the route and the handler's text. */
function mounts() {
  const found: { file: string; route: shared.RouteContract; handler: string }[] = [];
  for (const { file, source } of routeFiles()) {
    const imports = sharedImports(source);
    for (const chunk of source.split("mountRoute(app,").slice(1)) {
      const local = chunk.match(/^\s*(\w+)/)?.[1] ?? "";
      const route = (shared as Record<string, unknown>)[imports.get(local) ?? local] as
        | shared.RouteContract
        | undefined;
      if (!route) throw new Error(`${file}: ${local} is not a route of @jovi/shared`);
      // The handler ends at the two-space `});` the formatter writes. A handler that hands off to a
      // use case must check in the handler itself; the runtime guard also covers the rest.
      const parts = chunk.split(/\n {2}\}\);/);
      if (parts.length < 2) throw new Error(`${file}: the end of ${local}'s handler was not found`);
      found.push({ file, route, handler: parts[0] ?? "" });
    }
  }
  return found;
}

describe("the routes of the API", () => {
  it("given every *.routes.ts file, when its mountRoute calls are read, then each handler calls assertCan or assertMember unless its contract has noBusinessCheck", () => {
    const missing = mounts()
      .filter(
        ({ route, handler }) => !route.noBusinessCheck && !/assert(Can|Member)\(/.test(handler),
      )
      .map(({ file, route }) => `${file}: ${route.id}`);
    expect(missing).toEqual([]);
  });

  it("given the contract routes, when the mountRoute calls are read, then every route that needs sign-in is mounted", () => {
    const mounted = new Set(mounts().map(({ route }) => route.id));
    const unmounted = apiRoutes
      .filter((route) => route.access !== "public" && !mounted.has(route.id))
      .map((route) => route.id);
    expect(unmounted).toEqual([]);
  });

  it("given the contract, when noBusinessCheck is read, then only changePassword, confirmEmailChange, confirmPasswordReset, createBusiness, deleteMyAccount, endWebSession, exportJobs, getAccountDeletion, getAdminBusiness, getAdminDoor, getMyLogin, getMySchedule, joinInvite, listAdminChanges, listAdminFeatures, listAdminPlans, listCustomerFilterChoices, listMyBusinesses, listMyOffers, listMyThanks, listNotifications, logInWithPassword, lookAtPassedJob, markThanksSeen, previewInvite, readNotification, refreshWebSession, registerPushToken, removePushToken, requestAccountDeletionCode, requestEmailChange, requestPasswordReset, searchAdminBusinesses, searchCustomers, searchJobs, sendSignUpCode, sendSmsCode, setBusinessFeature, setBusinessPlan, setFeatureSwitch, setPlan, setUsername, signUp, startWebSession and verifySmsCode have it, each with a reason", () => {
    const exempted = apiRoutes.filter((route) => "noBusinessCheck" in route);
    expect(exempted.map((route) => route.id).sort()).toEqual([
      // Me > Login & security (B37): the caller's own login, not tied to a business.
      "changePassword",
      "confirmEmailChange",
      // Sign up and forgot password (B132): before login, the emailed code and limits guard them.
      "confirmPasswordReset",
      "createBusiness",
      // Delete my account (B323): the caller's own account across their businesses.
      "deleteMyAccount",
      // Web stay logged in (B118): the HttpOnly cookie proves the person, no business involved.
      "endWebSession",
      // Reads through searchJobs (B27), with the same checks.
      "exportJobs",
      "getAccountDeletion",
      // The admin page (B681): behind the same door as getAdminDoor.
      "getAdminBusiness",
      // The admin door (B680): an admin is in no business, the door checks the caller.
      "getAdminDoor",
      // The tech's own jobs across businesses (B138): jobs.my_schedule keeps only theirs.
      "getMyLogin",
      "getMySchedule",
      "joinInvite",
      "listAdminChanges",
      "listAdminFeatures",
      "listAdminPlans",
      // What the Customers filters offer (B1002): every business where the caller sees customers, as the list.
      "listCustomerFilterChoices",
      // The caller's own businesses for the New job picker (B80): live memberships only.
      "listMyBusinesses",
      // The tech's own open offers (B376): dispatch.my_open_offers keeps only theirs.
      "listMyOffers",
      // What was said about the tech's own jobs (B867): jobs.my_thanks keeps only theirs.
      "listMyThanks",
      "listNotifications",
      // Password login (B37): before login, the password, lockout and limits guard it.
      "logInWithPassword",
      // The code of a passed job (B661) is the proof: the caller may have no business yet.
      "lookAtPassedJob",
      // jobs.thanks_seen takes only the caller\'s own (B867).
      "markThanksSeen",
      // Invite preview (B38): before sign in, the one-time token is the proof, an IP limit guards it.
      "previewInvite",
      "readNotification",
      // Same as endWebSession: the cookie proves the person.
      "refreshWebSession",
      // Push tokens (B73): a phone is the caller's own, for all their businesses.
      "registerPushToken",
      "removePushToken",
      // The code for Delete my account (B391): goes to the caller's own login email.
      "requestAccountDeletionCode",
      "requestEmailChange",
      "requestPasswordReset",
      "searchAdminBusinesses",
      // The customers list across businesses (B25): customers.search keeps only those with
      // customer.view, live; a named businessId is checked with assertCan (customer.view).
      "searchCustomers",
      "searchJobs",
      "sendSignUpCode",
      // Pre-login routes (B42): no caller and no business yet, so nothing to check against.
      "sendSmsCode",
      "setBusinessFeature",
      "setBusinessPlan",
      "setFeatureSwitch",
      "setPlan",
      "setUsername",
      "signUp",
      // Log in step (B118): the bearer and its refresh token prove the person.
      "startWebSession",
      // Same: the caller gets a session from this call, never a business.
      "verifySmsCode",
    ]);
    for (const route of exempted) {
      expect((route as { noBusinessCheck: string }).noBusinessCheck.length).toBeGreaterThan(10);
    }
  });
});
