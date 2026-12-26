import { inspect } from "node:util";
import { type ApiError, defineRoute, type PermissionKey } from "@jovi/shared";
import { Hono } from "hono";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { AppError } from "../errors";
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
  const lines: string[] = [];
  const reporter = createFakeErrorReporter();
  app.use(requestContext(createLogger("debug", {}, (line) => lines.push(line))));
  app.onError(createErrorHandler(reporter));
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
  return { call, ran, lines, captured: reporter.captured };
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

  // B435. Spec: agent-os/specs/2026-12-23-0032-tech-adds-job
  it("Given a route that takes any one of several permissions, when a caller holds one of them, then it runs; a caller with none gets 403 permission_denied", async () => {
    const either = defineRoute({
      ...deleteNote,
      id: "deleteEither",
      path: "/v1/either/{noteId}",
      access: ["job.create", "job.add_own"],
    });
    const app = new Hono<AppEnv>();
    app.use(requestContext(createLogger("fatal")));
    app.onError(createErrorHandler(createFakeErrorReporter()));
    app.use("/v1/*", auth(verify));
    mountRoute(app, either, ({ caller }) => assertMember(caller, BUSINESS));
    const as = (token: string) =>
      app.request("/v1/either/n1", {
        method: "DELETE",
        headers: { authorization: `Bearer ${token}` },
      });

    const answers = [await as("job.create"), await as("job.add_own"), await as("job.close")];

    expect(answers.map((r) => r.status)).toEqual([204, 204, 403]);
    expect((await errorOf(answers[2] as Response)).code).toBe("permission_denied");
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

// Spec: agent-os/specs/2026-12-26-1810-unreadable-answers
describe("whose mistake a zod error is (B742)", () => {
  it("Given a typed route whose own data fails a zod check, when it runs, then the answer is 500 `internal_error` and it is reported once, as before", async () => {
    const { call, captured } = setup(() => z.object({ id: z.uuid() }).parse({ id: "bad row" }));

    const response = await call(`/v1/jobs/${JOB}/close`);

    expect(response.status).toBe(500);
    const error = await errorOf(response);
    expect(error).toMatchObject({ code: "internal_error", message: "Something went wrong" });
    expect(error).not.toHaveProperty("details");
    expect(captured).toHaveLength(1);
  });

  it('Given wrong params, query or body on a typed route, when it is called, then the answer is still 400 `validation_failed` "Check the fields" with the same `details`, the handler does not run and nothing is reported', async () => {
    const { call, ran, captured } = setup();
    const answers = [
      await call("/v1/jobs/not-a-uuid/close"),
      await call(`/v1/jobs/${JOB}/close?dryRun=maybe`),
      await call(`/v1/jobs/${JOB}/close`, { body: '{"amountCents":-1}' }),
    ];

    const seen = [];
    for (const response of answers) {
      const { code, message, details } = await errorOf(response);
      seen.push({ status: response.status, code, message, details });
    }

    const refused = { status: 400, code: "validation_failed", message: "Check the fields" };
    expect(seen).toEqual([
      { ...refused, details: [{ path: "jobId", message: "Invalid UUID" }] },
      {
        ...refused,
        details: [{ path: "dryRun", message: 'Invalid option: expected one of "yes"|"no"' }],
      },
      {
        ...refused,
        details: [{ path: "amountCents", message: "Too small: expected number to be >=0" }],
      },
    ]);
    expect(ran).toEqual([]);
    expect(captured).toEqual([]);
  });

  it("Given an answer outside its contract, with a name as a record key, when it is logged and reported, then neither holds the name", async () => {
    const listPrices = defineRoute({
      ...deleteNote,
      id: "listPrices",
      method: "get",
      path: "/v1/prices/{noteId}",
      response: {
        status: 200,
        schema: z.object({ prices: z.record(z.string(), z.number()) }),
      },
    });
    const lines: string[] = [];
    const reporter = createFakeErrorReporter();
    const app = new Hono<AppEnv>();
    app.use(requestContext(createLogger("debug", {}, (line) => lines.push(line))));
    app.onError(createErrorHandler(reporter));
    app.use("/v1/*", auth(verify));
    mountRoute(app, listPrices, ({ caller }) => {
      assertMember(caller, BUSINESS);
      return { prices: { "Maria Lopez": "x" } } as never;
    });

    const response = await app.request("/v1/prices/n1", {
      headers: { authorization: "Bearer job.close" },
    });

    expect(response.status).toBe(500);
    expect(reporter.captured).toHaveLength(1);
    const reported = inspect(reporter.captured[0]?.error, {
      depth: Number.POSITIVE_INFINITY,
      showHidden: true,
    });
    for (const text of [reported, lines.join()]) {
      expect(text).toContain("prices.*");
      expect(text).not.toMatch(/Maria|Lopez/);
    }
  });
});

// Spec: agent-os/specs/2026-12-19-0200-cheap-reads (B179).
describe("revalidating reads (B179)", () => {
  const listThings = defineRoute({
    id: "listThings",
    method: "get",
    path: "/v1/things",
    tag: "jobs",
    summary: "Things that rarely change",
    access: "signed_in",
    revalidate: "private, no-cache",
    response: { status: 200, schema: z.object({ things: z.array(z.string()) }) },
    errors: [{ status: 404, code: "not_found", when: "No such business" }],
  });
  const listPeople = defineRoute({
    id: "listPeople",
    method: "get",
    path: "/v1/people",
    tag: "identity",
    summary: "Names and phones that rarely change",
    access: "signed_in",
    revalidate: "no-store",
    response: { status: 200, schema: z.object({ names: z.array(z.string()) }) },
  });
  const listMoney = defineRoute({
    id: "listMoney",
    method: "get",
    path: "/v1/money",
    tag: "ledger",
    summary: "A read that is not marked revalidate",
    access: "signed_in",
    response: { status: 200, schema: z.object({ cents: z.int() }) },
  });

  function setupReads() {
    const state = { things: ["a"], fail: false };
    const app = new Hono<AppEnv>();
    app.use(requestContext(createLogger("fatal")));
    app.onError(createErrorHandler(createFakeErrorReporter()));
    app.use("/v1/*", auth(verify));
    mountRoute(app, listThings, ({ caller }) => {
      assertMember(caller, BUSINESS);
      if (state.fail) throw new AppError({ kind: "not_found", code: "not_found", message: "No" });
      return { things: state.things };
    });
    mountRoute(app, listPeople, ({ caller }) => {
      assertMember(caller, BUSINESS);
      return { names: ["Olive"] };
    });
    mountRoute(app, listMoney, ({ caller }) => {
      assertMember(caller, BUSINESS);
      return { cents: 100 };
    });
    const read = (path: string, headers: Record<string, string> = {}, token = "job.close") =>
      app.request(path, { headers: { authorization: `Bearer ${token}`, ...headers } });
    return { state, read };
  }

  it("Given a revalidate route, when it is answered, then the answer is 200 with a weak ETag and `Cache-Control: private, no-cache`", async () => {
    const { read } = setupReads();

    const response = await read("/v1/things");

    expect(response.status).toBe(200);
    expect(response.headers.get("etag")).toMatch(/^W\/"[A-Za-z0-9_-]+"$/);
    expect(response.headers.get("cache-control")).toBe("private, no-cache");
    expect(await response.json()).toEqual({ things: ["a"] });
  });

  it("Given a revalidate route with people's details (`no-store`), when it is read and read again with its ETag, then it has `Cache-Control: no-store` with a weak ETag, then 304", async () => {
    const { read } = setupReads();

    const first = await read("/v1/people");
    const etag = first.headers.get("etag") ?? "";
    const again = await read("/v1/people", { "if-none-match": etag });

    expect(first.status).toBe(200);
    expect(first.headers.get("cache-control")).toBe("no-store");
    expect(etag).toMatch(/^W\/"[A-Za-z0-9_-]+"$/);
    expect(again.status).toBe(304);
    expect(again.headers.get("cache-control")).toBe("no-store");
  });

  it("Given a caller who read it, when they read again with that ETag and nothing changed, then the answer is 304 with the same ETag and no body", async () => {
    const { read } = setupReads();
    const first = await read("/v1/things");
    const etag = first.headers.get("etag") ?? "";

    const again = await read("/v1/things", { "if-none-match": etag });

    expect(again.status).toBe(304);
    expect(again.headers.get("etag")).toBe(etag);
    expect(await again.text()).toBe("");
  });

  it("Given a caller who read it, when the data changes and they read with the old ETag, then the answer is 200 with the new body and a new ETag", async () => {
    const { read, state } = setupReads();
    const old = (await read("/v1/things")).headers.get("etag") ?? "";
    state.things = ["a", "b"];

    const again = await read("/v1/things", { "if-none-match": old });

    expect(again.status).toBe(200);
    expect(await again.json()).toEqual({ things: ["a", "b"] });
    expect(old).toMatch(/^W\//);
    expect(again.headers.get("etag")).toMatch(/^W\//);
    expect(again.headers.get("etag")).not.toBe(old);
  });

  it("Given an If-None-Match with several values, when one matches, then the answer is 304", async () => {
    const { read } = setupReads();
    const etag = (await read("/v1/things")).headers.get("etag") ?? "";

    const again = await read("/v1/things", { "if-none-match": `W/"other", ${etag}` });

    expect(again.status).toBe(304);
  });

  it("Given an `If-None-Match` that does not match (another ETag, or junk), when a caller reads, then the answer is 200 with the full body", async () => {
    const { read } = setupReads();

    const other = await read("/v1/things", { "if-none-match": 'W/"someone-else"' });
    const junk = await read("/v1/things", { "if-none-match": "%%not an etag%%" });

    expect([other.status, junk.status]).toEqual([200, 200]);
    expect(other.headers.get("etag")).toMatch(/^W\//);
    expect(await other.json()).toEqual({ things: ["a"] });
    expect(await junk.json()).toEqual({ things: ["a"] });
  });

  it("Given `If-None-Match: *`, when a caller reads a revalidate route, then the answer is 304", async () => {
    const { read } = setupReads();

    const response = await read("/v1/things", { "if-none-match": "*" });

    expect(response.status).toBe(304);
  });

  it("Given a read that fails (404, 403), when it is answered, then it has no `ETag` and is never 304", async () => {
    const { read, state } = setupReads();
    const etag = (await read("/v1/things")).headers.get("etag") ?? "";
    state.fail = true;

    const notFound = await read("/v1/things", { "if-none-match": etag });
    const noToken = await read("/v1/things", { "if-none-match": "*" }, "");

    expect(notFound.status).toBe(404);
    expect(notFound.headers.get("etag")).toBeNull();
    expect([401, 403]).toContain(noToken.status);
    expect(noToken.headers.get("etag")).toBeNull();
  });

  it("Given a read not marked `revalidate`, when it is answered, then it has `Cache-Control: no-store` and no `ETag`, and an `If-None-Match` still gets 200", async () => {
    const { read } = setupReads();

    const response = await read("/v1/money", { "if-none-match": "*" });

    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(response.headers.get("etag")).toBeNull();
  });
});

// B511. Spec: agent-os/specs/2026-12-23-1150-unknown-notice
describe("a route with response.reads (B511)", () => {
  it("Given a route with `reads`, when a handler answers a value only `reads` takes, then the API answers 500 `internal_error`", async () => {
    const getKind = defineRoute({
      id: "getKind",
      method: "get",
      path: "/v1/kinds",
      tag: "jobs",
      summary: "Test route",
      access: "signed_in",
      noBusinessCheck: "Test route",
      response: {
        status: 200,
        schema: z.object({ kind: z.literal("known") }),
        reads: z.object({ kind: z.string() }),
      },
    });
    const app = new Hono<AppEnv>();
    app.use(requestContext(createLogger("fatal")));
    app.onError(createErrorHandler(createFakeErrorReporter()));
    app.use("/v1/*", auth(verify));
    mountRoute(app, getKind, () => ({ kind: "newer" }) as never);

    const response = await app.request("/v1/kinds", {
      headers: { authorization: "Bearer job.close" },
    });

    expect(response.status).toBe(500);
    expect(await response.json()).toMatchObject({ error: { code: "internal_error" } });
  });
});
