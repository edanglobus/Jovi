import { type ApiError, defineRoute, type PermissionKey } from "@jovi/shared";
import { Hono } from "hono";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { createLogger } from "../logger";
import { createFakeErrorReporter } from "../monitoring";
import {
  type AppEnv,
  assertCan,
  assertMember,
  auth,
  createErrorHandler,
  mountRoute,
  requestContext,
} from "./index";
import type { Caller } from "./token";

const BUSINESS = "0193b6a0-7c00-7000-8000-00000000000a";
const JOB = "0193b6a0-7c00-7000-8000-0000000000b1";
const KEY = "0193b6a0-7c00-7000-8000-0000000000c1";

const closeJob = defineRoute({
  id: "closeJob",
  method: "post",
  path: "/v1/jobs/{jobId}/close",
  tag: "jobs",
  summary: "Close a job",
  access: "job.close",
  idempotent: true,
  params: z.object({ jobId: z.uuid() }),
  query: z.object({ dryRun: z.enum(["yes", "no"]).default("no") }),
  body: z.object({ amountCents: z.int().min(0) }),
  response: { status: 201, schema: z.object({ id: z.uuid(), amountCents: z.int() }) },
});

const deleteNote = defineRoute({
  id: "deleteNote",
  method: "delete",
  path: "/v1/notes/{noteId}",
  tag: "jobs",
  summary: "Delete a note",
  access: "signed_in",
  params: z.object({ noteId: z.string() }),
  response: { status: 204 },
});

/** Signs in anyone whose token is their comma-separated permissions. */
const verify = async (token: string): Promise<Caller> => ({
  userId: "u1",
  businesses: { [BUSINESS]: token.split(",").filter(Boolean) as PermissionKey[] },
});

function setup(answer: (input: unknown) => unknown = (input) => input) {
  const app = new Hono<AppEnv>();
  const ran: unknown[] = [];
  app.use(requestContext(createLogger("fatal")));
  app.onError(createErrorHandler(createFakeErrorReporter()));
  app.use("/v1/*", auth(verify));
  mountRoute(app, closeJob, ({ params, query, body, idempotencyKey, caller }) => {
    assertCan(caller, BUSINESS, "job.close");
    ran.push({ params, query, body, idempotencyKey, userId: caller.userId });
    return answer({ id: params.jobId, amountCents: body.amountCents }) as never;
  });
  mountRoute(app, deleteNote, ({ caller }) => {
    assertMember(caller, BUSINESS);
    ran.push("deleted");
  });
  const call = (
    path: string,
    { token = "job.close", body = '{"amountCents":100}', key = KEY, method = "POST" } = {},
  ) =>
    app.request(path, {
      method,
      body: method === "POST" ? body : null,
      headers: {
        authorization: `Bearer ${token}`,
        "content-type": "application/json",
        ...(key ? { "idempotency-key": key } : {}),
      },
    });
  return { call, ran };
}

const errorOf = async (response: Response) => ((await response.json()) as ApiError).error;

describe("mounting a route", () => {
  it("Given wrong params, query or body, when the route is called, then it gets 400 validation_failed with details and the handler does not run", async () => {
    const { call, ran } = setup();

    const badParam = await call("/v1/jobs/not-a-uuid/close");
    const badQuery = await call(`/v1/jobs/${JOB}/close?dryRun=maybe`);
    const badBody = await call(`/v1/jobs/${JOB}/close`, { body: '{"amountCents":-1}' });

    expect([badParam.status, badQuery.status, badBody.status]).toEqual([400, 400, 400]);
    const error = await errorOf(badBody);
    expect(error.code).toBe("validation_failed");
    expect(error.details?.[0]?.path).toBe("amountCents");
    expect(ran).toEqual([]);
  });

  it("Given a body that is not JSON, when the route is called, then it gets 400 validation_failed", async () => {
    const { call, ran } = setup();

    const response = await call(`/v1/jobs/${JOB}/close`, { body: "amount=100" });

    expect(response.status).toBe(400);
    expect((await errorOf(response)).code).toBe("validation_failed");
    expect(ran).toEqual([]);
  });

  it("Given a caller without the route's permission, when they call it, then they get 403 permission_denied and the handler does not run", async () => {
    const { call, ran } = setup();

    const response = await call(`/v1/jobs/${JOB}/close`, { token: "job.create" });

    expect(response.status).toBe(403);
    expect((await errorOf(response)).code).toBe("permission_denied");
    expect(ran).toEqual([]);
  });

  it("Given a money route, when the Idempotency-Key is missing or not a UUID, then it gets 400 idempotency_key_required", async () => {
    const { call, ran } = setup();

    const missing = await call(`/v1/jobs/${JOB}/close`, { key: "" });
    const notUuid = await call(`/v1/jobs/${JOB}/close`, { key: "retry-1" });

    expect([missing.status, notUuid.status]).toEqual([400, 400]);
    expect((await errorOf(notUuid)).code).toBe("idempotency_key_required");
    expect(ran).toEqual([]);
  });

  it("Given a handler answer with extra fields, when it is sent, then only the contract's fields reach the caller", async () => {
    const { call, ran } = setup((input) => ({ ...(input as object), techPhone: "+15550100" }));

    const response = await call(`/v1/jobs/${JOB}/close?dryRun=yes`);

    expect(await response.json()).toEqual({ id: JOB, amountCents: 100 });
    expect(ran).toEqual([
      {
        params: { jobId: JOB },
        query: { dryRun: "yes" },
        body: { amountCents: 100 },
        idempotencyKey: KEY,
        userId: "u1",
      },
    ]);
  });

  it("Given a handler answer that breaks the contract, when it is sent, then the caller gets 500 internal_error", async () => {
    const { call } = setup(() => ({ id: "not-a-uuid" }));

    const response = await call(`/v1/jobs/${JOB}/close`);

    expect(response.status).toBe(500);
    expect((await errorOf(response)).code).toBe("internal_error");
  });

  it("Given a route mounted before auth by mistake, when it is called with a token, then it gets 401 not_signed_in", async () => {
    const app = new Hono<AppEnv>();
    app.use(requestContext(createLogger("fatal")));
    app.onError(createErrorHandler(createFakeErrorReporter()));
    mountRoute(app, deleteNote, () => undefined);
    app.use("/v1/*", auth(verify));

    const response = await app.request("/v1/notes/n1", {
      method: "DELETE",
      headers: { authorization: "Bearer job.close" },
    });

    expect(response.status).toBe(401);
    expect((await errorOf(response)).code).toBe("not_signed_in");
  });

  it("Given a handler whose own data fails a zod check, when it runs, then the caller gets 500 internal_error, not 400", async () => {
    const { call } = setup(() => z.object({ id: z.uuid() }).parse({ id: "bad row" }));

    const response = await call(`/v1/jobs/${JOB}/close`);

    expect(response.status).toBe(500);
    expect((await errorOf(response)).code).toBe("internal_error");
  });

  it("Given a 201 or 204 route, when it succeeds, then it answers with that status", async () => {
    const { call, ran } = setup();

    const created = await call(`/v1/jobs/${JOB}/close`);
    const deleted = await call("/v1/notes/n1", { method: "DELETE", token: "any" });

    expect([created.status, deleted.status]).toEqual([201, 204]);
    expect(await deleted.text()).toBe("");
    expect(ran).toContain("deleted");
  });
});
