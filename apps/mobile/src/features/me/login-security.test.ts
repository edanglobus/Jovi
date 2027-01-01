// Spec: agent-os/specs/2026-12-19-0731-phone-password-login (B44): Me > Login & security, read
// only, from `GET /v1/me/login`. The screen's logic is plain .ts (login-security.ts, me-links.ts);
// route files and the root layout guard are checked on disk.
import {
  type ApiClient,
  ApiFailure,
  type ApiResult,
  type MyLogin,
  PRODUCT_NAME,
  type RouteContract,
} from "@jovi/shared";
import { QueryClient } from "@tanstack/react-query";
import { describe, expect, it } from "vitest";
import { errorCodeOf, loginSecurityView, myLoginQuery } from "./login-security";
import { meLinks } from "./me-links";

// The app has no @types/node, so type just the fs calls we use.
interface Fs {
  existsSync(path: URL): boolean;
  readFileSync(path: URL, encoding: "utf8"): string;
}
const fs = (
  globalThis as unknown as { process: { getBuiltinModule(id: string): unknown } }
).process.getBuiltinModule("node:fs") as Fs;
const appDir = new URL("../../app/", import.meta.url);

const DANI: MyLogin = { email: "dani@example.com", username: "dani.levi" };

type Answer = ApiResult<unknown>;
const fail = (status: number | undefined, code: string) =>
  ({ ok: false, ...(status ? { status } : {}), error: { code, message: "m" } }) as Answer;

function fakeApi(...answers: Answer[]) {
  const calls: { id: string; input: unknown }[] = [];
  const api = {
    call: (async (route: RouteContract, input: unknown) => {
      calls.push({ id: route.id, input });
      return answers[Math.min(calls.length - 1, answers.length - 1)];
    }) as ApiClient["call"],
  };
  return { api, calls };
}

const shown = (login: MyLogin) =>
  loginSecurityView({ isPending: false, data: login, errorCode: null });

function readyView(login: MyLogin) {
  const view = shown(login);
  if (view.state !== "ready") throw new Error(`expected ready, got ${view.state}`);
  return view;
}

const row = (login: MyLogin, key: "username" | "email" | "password") =>
  readyView(login).rows.find((r) => r.key === key);

describe("Me > Login & security (B44)", () => {
  // The row and the screen read "Account" since B324 (design v0-release/phone-delete-account).
  it('Given a signed-in person, when the Me tab shows, then it has an "Account" row that opens the login rows', () => {
    const link = meLinks.find((l) => l.label === "Account");

    expect(link?.href).toBe("/login-security");
    expect(fs.existsSync(new URL("login-security.tsx", appDir))).toBe(true);
    expect(fs.readFileSync(new URL("(tabs)/me.tsx", appDir), "utf8")).toMatch(/features\/me/);
  });

  it(`Given Login & security, when it loads, then it shows "Account", "How you get into ${PRODUCT_NAME}. One login for every business you work with." and the login email from \`GET /v1/me/login\``, async () => {
    const { api } = fakeApi({ ok: true, value: DANI });
    const login = await new QueryClient().fetchQuery(myLoginQuery(api, "u-dani"));

    const view = readyView(login);

    expect(view.title).toBe("Account");
    expect(view.subtitle).toBe(
      `How you get into ${PRODUCT_NAME}. One login for every business you work with.`,
    );
    expect(view.rows.find((r) => r.key === "email")?.value).toBe("dani@example.com");
  });

  it("Given a person with a username, when Login & security shows, then the Username row shows it", () => {
    expect(row(DANI, "username")).toMatchObject({ label: "Username", value: "dani.levi" });
  });

  it('Given a person with no username, when Login & security shows, then the Username row says "Not set"', () => {
    expect(row({ ...DANI, username: null }, "username")).toMatchObject({
      label: "Username",
      value: "Not set",
    });
  });

  it('Given Login & security, when it shows, then the Password row says "Set" and never shows the password or its length', () => {
    const password = row(DANI, "password");

    expect(password).toMatchObject({ label: "Password", value: "Set" });
    expect(JSON.stringify(readyView(DANI))).not.toMatch(/[•*●]|\d+ characters/);
  });

  it('Given Login & security, when it shows, then no phone, pending email or "Remove password login" is shown', () => {
    const view = readyView(DANI);

    expect(view.rows.map((r) => r.key).sort()).toEqual(["email", "password", "username"]);
    expect(JSON.stringify(view)).not.toMatch(/phone|pending|Remove password login/i);
  });

  it('Given Login & security, when it shows, then the footer says to log out and press "Forgot password" to get an emailed code', () => {
    const { footer } = readyView(DANI);

    expect(footer).toMatch(/log out/i);
    expect(footer).toContain('"Forgot password?"');
    expect(footer).toMatch(/email/i);
    expect(footer).toMatch(/code/i);
    expect(footer).not.toMatch(/text|phone|SMS/i);
  });

  it('Given `GET /v1/me/login` fails or there is no network, when Login & security opens, then an error with "Try again" shows and "Try again" loads it again', async () => {
    const failed = loginSecurityView({ isPending: false, errorCode: "login_not_found" });
    const offline = loginSecurityView({ isPending: false, errorCode: "service_unavailable" });
    const { api, calls } = fakeApi(fail(undefined, "service_unavailable"), {
      ok: true,
      value: DANI,
    });
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });

    const firstTry = await client
      .fetchQuery(myLoginQuery(api, "u-dani"))
      .catch((error: unknown) => error);
    const tryAgain = await client.fetchQuery({ ...myLoginQuery(api, "u-dani"), staleTime: 0 });

    const notApi = loginSecurityView({ isPending: false, errorCode: errorCodeOf(new Error("x")) });

    expect(failed).toMatchObject({ state: "failed", tryAgain: "Try again" });
    expect(notApi).toMatchObject({ state: "failed", tryAgain: "Try again" });
    expect(offline).toMatchObject({ state: "offline", tryAgain: "Try again" });
    expect(firstTry).toBeInstanceOf(ApiFailure);
    expect(errorCodeOf(firstTry)).toBe("service_unavailable");
    expect(errorCodeOf(null)).toBeNull();
    expect(tryAgain).toEqual(DANI);
    expect(calls).toHaveLength(2);
  });
});

describe("Login & security permissions (B44)", () => {
  it("Given no one is signed in, when Login & security is asked for, then it cannot be opened (signed out, only the log in screens exist)", () => {
    const layout = fs.readFileSync(new URL("_layout.tsx", appDir), "utf8");
    const signedIn = layout.slice(layout.indexOf('guard={screen === "tabs"}'));
    const signedInBlock = signedIn.slice(0, signedIn.indexOf("</Stack.Protected>"));

    expect(signedInBlock).toContain('name="login-security"');
    expect(layout.indexOf('name="login-security"')).toBe(
      layout.lastIndexOf('name="login-security"'),
    );
    expect(fs.existsSync(new URL("(auth)/login-security.tsx", appDir))).toBe(false);
  });

  it("Given a signed-in person, when Login & security loads, then the app asks `GET /v1/me/login` with no user id, so it only ever shows the caller's own login", async () => {
    const { api, calls } = fakeApi({ ok: true, value: DANI });

    await new QueryClient().fetchQuery(myLoginQuery(api, "u-dani"));

    expect(calls).toHaveLength(1);
    expect(calls[0]?.id).toBe("getMyLogin");
    expect(calls[0]?.input ?? {}).toEqual({});
  });

  it("Given two signed-in people on one phone, when each reads Login & security, then their reads use different keys, so one never sees the other's login", () => {
    const { api } = fakeApi({ ok: true, value: DANI });

    const dani = myLoginQuery(api, "u-dani").queryKey;
    const avi = myLoginQuery(api, "u-avi").queryKey;

    expect(dani).not.toEqual(avi);
    expect(dani).toContain("u-dani");
  });
});
