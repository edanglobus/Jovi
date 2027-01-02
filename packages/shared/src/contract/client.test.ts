import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import {
  type ApiClientOptions,
  type ApiRequest,
  type ApiResponse,
  createApiClient,
} from "./client";
import { defineRoute } from "./route";

const JOB_ID = "0193b0a0-0000-7000-8000-0000000000a1";
const KEY = "0193b0a0-0000-7000-8000-0000000000b2";

const getThing = defineRoute({
  id: "getThing",
  method: "get",
  path: "/v1/things/{thingId}/parts",
  tag: "jobs",
  summary: "Test route",
  access: "signed_in",
  params: z.object({ thingId: z.uuid() }),
  query: z.object({ limit: z.coerce.number().int().optional(), cursor: z.string().optional() }),
  response: { status: 200, schema: z.object({ name: z.string() }) },
});

const payThing = defineRoute({
  id: "payThing",
  method: "post",
  path: "/v1/things",
  tag: "jobs",
  summary: "Test route",
  access: "signed_in",
  idempotent: true,
  body: z.object({ amountCents: z.int().min(0).max(10_000_000) }),
  response: { status: 201, schema: z.object({ id: z.string() }) },
});

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

function setup(overrides: Partial<ApiClientOptions> = {}) {
  const fetch = vi.fn(
    async (_url: string, _init?: ApiRequest): Promise<ApiResponse> => json(200, { name: "ok" }),
  );
  const onUnauthorized = vi.fn();
  const client = createApiClient({
    baseUrl: "https://api.test",
    fetch,
    getAccessToken: async () => "token-1",
    onUnauthorized,
    newId: () => "0193b0a0-0000-7000-8000-0000000000c3",
    ...overrides,
  });
  const sent = () => {
    const [url, init] = fetch.mock.calls[0] ?? [];
    return { url, headers: new Headers(init?.headers), init };
  };
  return { client, fetch, onUnauthorized, sent };
}

describe("createApiClient", () => {
  it("Given a route with path params and a query, when it is called, then the URL is the base URL plus the path with the params filled in and the query", async () => {
    const { client, sent } = setup();
    const result = await client.call(getThing, {
      params: { thingId: JOB_ID },
      query: { limit: 5, cursor: "a b" },
    });
    expect(result).toEqual({ ok: true, value: { name: "ok" } });
    expect(sent().url).toBe(`https://api.test/v1/things/${JOB_ID}/parts?limit=5&cursor=a+b`);
    expect(sent().init?.method).toBe("GET");
  });

  it("Given a signed-in person, when a route is called, then the request carries `Authorization: Bearer <access token>`", async () => {
    const { client, sent } = setup();
    await client.call(getThing, { params: { thingId: JOB_ID } });
    expect(sent().headers.get("authorization")).toBe("Bearer token-1");
  });

  it("Given no session, when a route is called, then the request carries no Authorization header", async () => {
    const { client, sent } = setup({ getAccessToken: async () => null });
    await client.call(getThing, { params: { thingId: JOB_ID } });
    expect(sent().headers.has("authorization")).toBe(false);
  });

  it("Given an idempotent route, when it is called, then the request carries an `Idempotency-Key` UUID, the same one when the caller retries with it", async () => {
    const { client, fetch, sent } = setup();
    fetch.mockImplementation(async () => json(201, { id: "x" }));
    await client.call(payThing, { body: { amountCents: 100 } });
    expect(sent().headers.get("idempotency-key")).toBe("0193b0a0-0000-7000-8000-0000000000c3");
    expect(sent().headers.get("content-type")).toBe("application/json");
    expect(sent().init?.body).toBe(JSON.stringify({ amountCents: 100 }));

    fetch.mockClear();
    await client.call(payThing, { body: { amountCents: 100 }, idempotencyKey: KEY });
    await client.call(payThing, { body: { amountCents: 100 }, idempotencyKey: KEY });
    const keys = fetch.mock.calls.map(([, init]) =>
      new Headers(init?.headers).get("idempotency-key"),
    );
    expect(keys).toEqual([KEY, KEY]);
  });

  it("Given a route whose key is optional (B698), when it is called with no key and with one, then a new key goes, then the caller's", async () => {
    const { client, fetch } = setup();
    fetch.mockImplementation(async () => json(201, { id: "x" }));
    const optional = defineRoute({ ...payThing, idempotent: "optional" });

    await client.call(optional, { body: { amountCents: 100 } });
    await client.call(optional, { body: { amountCents: 100 }, idempotencyKey: KEY });

    const keys = fetch.mock.calls.map(([, init]) =>
      new Headers(init?.headers).get("idempotency-key"),
    );
    expect(keys).toEqual(["0193b0a0-0000-7000-8000-0000000000c3", KEY]);
  });

  it("Given a route that is not idempotent, when it is called, then it sends no Idempotency-Key", async () => {
    const { client, sent } = setup();
    await client.call(getThing, { params: { thingId: JOB_ID } });
    expect(sent().headers.has("idempotency-key")).toBe(false);
  });

  it("Given a body the route's schema refuses, when it is called, then no request is sent and the answer is `validation_failed`", async () => {
    const { client, fetch } = setup();
    const result = await client.call(payThing, { body: { amountCents: -1 } });
    expect(fetch).not.toHaveBeenCalled();
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.code).toBe("validation_failed");
      expect(result.error.details?.[0]?.path).toBe("amountCents");
    }
  });

  it("Given an amount over the limit, then the field's words are simple ones", async () => {
    const { client } = setup();
    const result = await client.call(payThing, { body: { amountCents: 10_000_001 } });
    expect(result.ok ? null : result.error.details).toEqual([
      { path: "amountCents", message: "Use up to $100,000." },
    ]);
  });

  it("Given the API answers with the error body, when the client reads it, then it returns that code and message as a value, not a throw", async () => {
    const { client, fetch } = setup();
    fetch.mockImplementation(async () =>
      json(409, { error: { code: "open_job_exists", message: "Open job", requestId: "r1" } }),
    );
    const result = await client.call(getThing, { params: { thingId: JOB_ID } });
    expect(result).toEqual({
      ok: false,
      status: 409,
      error: { code: "open_job_exists", message: "Open job", requestId: "r1" },
    });
  });

  it("Given the API answers 401, when the client reads it, then the app signs the person out", async () => {
    const { client, fetch, onUnauthorized } = setup();
    fetch.mockImplementation(async () =>
      json(401, { error: { code: "unauthorized", message: "Sign in" } }),
    );
    const result = await client.call(getThing, { params: { thingId: JOB_ID } });
    // With the token it sent, so a 401 for an old token can't end a newer session.
    expect(onUnauthorized).toHaveBeenCalledExactlyOnceWith("token-1");
    expect(result.ok).toBe(false);
  });

  it("Given no API URL in config, when a route is called, then no request is sent and the answer is `service_unavailable`", async () => {
    const { client, fetch } = setup({ baseUrl: undefined });
    const result = await client.call(getThing, { params: { thingId: JOB_ID } });
    expect(fetch).not.toHaveBeenCalled();
    expect(!result.ok && result.error.code).toBe("service_unavailable");
  });

  it("Given a network failure, when a route is called, then the answer is `service_unavailable`", async () => {
    const { client, fetch } = setup();
    fetch.mockImplementation(async () => {
      throw new TypeError("Network request failed");
    });
    const result = await client.call(getThing, { params: { thingId: JOB_ID } });
    expect(!result.ok && result.error.code).toBe("service_unavailable");
    expect(!result.ok && result.cause).toBeInstanceOf(TypeError);
  });

  it("Given an answer that does not match the route's response schema, when the client reads it, then it returns `internal_error`", async () => {
    const { client, fetch } = setup();
    fetch.mockImplementation(async () => json(200, { name: 42 }));
    const result = await client.call(getThing, { params: { thingId: JOB_ID } });
    expect(!result.ok && result.error.code).toBe("internal_error");
  });

  it("Given an error answer that is not JSON, when the client reads it, then it returns `internal_error`", async () => {
    const { client, fetch } = setup();
    fetch.mockImplementation(async () => new Response("<html>", { status: 502 }));
    const result = await client.call(getThing, { params: { thingId: JOB_ID } });
    expect(result).toMatchObject({ ok: false, status: 502, error: { code: "internal_error" } });
  });

  it("Given a 204 route, when it answers, then the value is undefined", async () => {
    const del = defineRoute({
      ...getThing,
      id: "delThing",
      method: "delete",
      response: { status: 204 },
    });
    const { client, fetch } = setup();
    fetch.mockImplementation(async () => new Response(null, { status: 204 }));
    const result = await client.call(del, { params: { thingId: JOB_ID } });
    expect(result).toEqual({ ok: true, value: undefined });
  });
});

// B647. Spec: agent-os/specs/2026-12-25-1947-help-and-email-limit
describe("the wait in a refusal (B647)", () => {
  const LIMITED = { error: { code: "rate_limited", message: "Too many tries" } };
  const call = (answer: ApiResponse) =>
    setup({ fetch: async () => answer }).client.call(getThing, { params: { thingId: JOB_ID } });

  it("Given a refusal with `Retry-After: 600`, then the result has `retryAfterSeconds` 600, beside its status and error", async () => {
    const answer = Response.json(LIMITED, { status: 429, headers: { "Retry-After": "600" } });

    const result = await call(answer);

    expect(result).toEqual({
      ok: false,
      status: 429,
      error: LIMITED.error,
      retryAfterSeconds: 600,
    });
  });

  // A guard: it holds today.
  it.each<[string, Record<string, string>]>([
    ["none", {}],
    ["empty", { "Retry-After": "" }],
    ["0", { "Retry-After": "0" }],
    ["negative", { "Retry-After": "-5" }],
    ["not whole", { "Retry-After": "1.5" }],
    ["a date", { "Retry-After": "Sat, 26 Dec 2026 20:20:00 GMT" }],
  ])(
    "Given a refusal with no `Retry-After`, or one that is empty, 0, negative, not whole or a date, then the result has no `retryAfterSeconds` (%s)",
    async (_what, headers) => {
      const result = await call(Response.json(LIMITED, { status: 429, headers }));

      expect(result).toMatchObject({ ok: false, status: 429, error: LIMITED.error });
      expect(result).not.toHaveProperty("retryAfterSeconds");
    },
  );
});

// B511. Spec: agent-os/specs/2026-12-23-1150-unknown-notice
describe("response.reads (B511)", () => {
  it("Given a route with `response.reads`, when the client gets an answer, then it is checked with `reads`; a route without it is checked with `schema`", async () => {
    const schema = z.object({ name: z.literal("known") });
    const route = {
      id: "getThing",
      method: "get",
      path: "/v1/things",
      tag: "jobs",
      summary: "Test route",
      access: "signed_in",
    } as const;
    const tolerant = defineRoute({
      ...route,
      response: { status: 200, schema, reads: z.object({ name: z.string() }) },
    });
    const strict = defineRoute({ ...route, response: { status: 200, schema } });
    const { client } = setup({ fetch: async () => json(200, { name: "newer" }) });

    const read = await client.call(tolerant, {});
    const checked = await client.call(strict, {});

    expect(read).toEqual({ ok: true, value: { name: "newer" } });
    expect(checked).toMatchObject({ ok: false, error: { code: "internal_error" } });
  });
});

// B604. Spec: agent-os/specs/2026-12-25-1831-time-limit-and-offline
describe("the time limit (B604)", () => {
  const LIMIT_MS = 35_000;
  const BODY_LIMIT_MS = 120_000;
  const NO_ANSWER = {
    ok: false,
    error: { code: "service_unavailable", message: expect.any(String) },
    cause: expect.any(Error),
  };
  const never = <T>() => new Promise<T>(() => undefined);
  const comes = <T>(ms: number, value: T) =>
    new Promise<T>((resolve) => setTimeout(() => resolve(value), ms));
  const pass = (ms: number) => vi.advanceTimersByTimeAsync(ms);

  const signalOf = (init: ApiRequest | undefined) =>
    (init as { signal?: AbortSignal } | undefined)?.signal;
  /** No answer, until the request is aborted: then it throws, as a real fetch does. */
  const hungFetch = (_url: string, init?: ApiRequest) =>
    new Promise<ApiResponse>((_, reject) => {
      const signal = signalOf(init);
      signal?.addEventListener("abort", () => reject(signal.reason));
    });

  /** Calls `getThing`; `answer()` is undefined while the call still waits. */
  function start(overrides: Partial<ApiClientOptions> = {}) {
    const all = setup(overrides);
    let answer: unknown;
    const begin = () =>
      void all.client.call(getThing, { params: { thingId: JOB_ID } }).then((result) => {
        answer = result;
      });
    return { ...all, begin, answer: () => answer, signal: () => signalOf(all.sent().init) };
  }

  beforeEach(() => {
    vi.useFakeTimers({ now: Date.parse("2026-12-25T18:00:00Z") });
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("Given a call with no answer, when `API_LIMIT_MS` is over, then it ends with `service_unavailable`, no status and a cause, and its request is aborted", async () => {
    const { begin, fetch, answer, signal } = start();
    fetch.mockImplementation(hungFetch);
    begin();

    await pass(LIMIT_MS);

    expect(answer()).toEqual(NO_ANSWER);
    expect(signal()?.aborted).toBe(true);
  });

  // A guard: it holds today.
  it("Given a call with no answer, when a moment less than the limit went by, then it still waits", async () => {
    const { begin, fetch, answer } = start();
    fetch.mockImplementation(() => comes(LIMIT_MS, json(200, { name: "ok" })));
    begin();

    await pass(LIMIT_MS - 1);

    expect(fetch).toHaveBeenCalledOnce();
    expect(answer()).toBeUndefined();
  });

  it("Given an answer just inside the limit whose body takes a while more, when the body comes inside its own limit, then the call works", async () => {
    const { begin, fetch, answer } = start();
    const json = () => comes(BODY_LIMIT_MS - 1, { name: "big" });
    fetch.mockImplementation(() => comes(LIMIT_MS - 1, { ok: true, status: 200, json }));
    begin();

    await pass(LIMIT_MS + BODY_LIMIT_MS);

    expect(answer()).toEqual({ ok: true, value: { name: "big" } });
  });

  it("Given a good answer whose body never comes, when `BODY_LIMIT_MS` is over, then it ends with `service_unavailable` and no status, and its request is aborted", async () => {
    const { begin, fetch, answer, signal } = start();
    fetch.mockImplementation(async () => ({ ok: true, status: 200, json: never }));
    begin();

    await pass(BODY_LIMIT_MS - 1);
    const before = answer();
    await pass(1);

    expect(before).toBeUndefined();
    expect(answer()).toEqual(NO_ANSWER);
    expect(signal()?.aborted).toBe(true);
  });

  it("Given a refusal whose body never comes, when the limit is over, then it keeps its status, and a 401 still signs out", async () => {
    const { begin, fetch, answer, onUnauthorized, signal } = start();
    fetch.mockImplementation(async () => ({ ok: false, status: 401, json: never }));
    begin();

    await pass(LIMIT_MS);

    expect(answer()).toMatchObject({ ok: false, status: 401, error: { code: "internal_error" } });
    expect(onUnauthorized).toHaveBeenCalledExactlyOnceWith("token-1");
    expect(signal()?.aborted).toBe(true);
  });

  it("Given a refusal with `Retry-After: 600` whose body never comes, when the limit is over, then it still has `retryAfterSeconds` 600 (B647)", async () => {
    const { begin, fetch, answer } = start();
    const headers = new Headers({ "Retry-After": "600" });
    fetch.mockImplementation(async () => ({ ok: false, status: 429, headers, json: never }));
    begin();

    await pass(LIMIT_MS);

    expect(answer()).toMatchObject({ ok: false, status: 429, retryAfterSeconds: 600 });
  });

  it("Given a token that never comes, when the limit is over, then the call ends with `service_unavailable`, and nothing is sent when the token comes later", async () => {
    const { begin, fetch, answer } = start({
      getAccessToken: () => comes(LIMIT_MS + 1000, "token-1"),
    });
    begin();

    await pass(LIMIT_MS);
    const atLimit = answer();
    await pass(LIMIT_MS);

    expect(atLimit).toEqual(NO_ANSWER);
    expect(fetch).not.toHaveBeenCalled();
  });

  // A guard: it holds today.
  it("Given a token read that throws, then the call throws the same error as before", async () => {
    const broken = new Error("keychain locked");
    const { client, fetch } = setup({ getAccessToken: () => Promise.reject(broken) });

    const call = client.call(getThing, { params: { thingId: JOB_ID } });

    await expect(call).rejects.toBe(broken);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("Given a call that timed out, when its answer comes later as a 401, then no one is signed out", async () => {
    const { begin, fetch, answer, onUnauthorized } = start();
    const late = json(401, { error: { code: "unauthorized", message: "Sign in" } });
    fetch.mockImplementation(() => comes(LIMIT_MS + 1000, late));
    begin();

    await pass(LIMIT_MS + 2000);

    expect(answer()).toEqual(NO_ANSWER);
    expect(onUnauthorized).not.toHaveBeenCalled();
  });

  it.each<[string, () => Promise<ApiResponse>]>([
    ["answered", async () => json(200, { name: "ok" })],
    ["refused", async () => json(409, { error: { code: "open_job_exists", message: "Open" } })],
    ["found no network", () => Promise.reject(new TypeError("Network request failed"))],
  ])(
    "Given a call that was answered or refused, or found no network, then no timer is left and its request is not aborted (%s)",
    async (_how, reply) => {
      const { begin, fetch, answer, signal } = start();
      fetch.mockImplementation(reply);
      begin();
      await pass(0);
      const timers = vi.getTimerCount();

      await pass(2 * LIMIT_MS);

      expect(answer()).toBeDefined();
      expect(timers).toBe(0);
      expect(signal()?.aborted).toBe(false);
    },
  );

  // The key is a guard; that the first call ends is new.
  it("Given a once-only call that timed out, when it is sent again with its key, then the same key goes out", async () => {
    const { client, fetch } = setup();
    const input = { body: { amountCents: 100 }, idempotencyKey: KEY };
    let first: unknown;
    fetch.mockImplementationOnce(hungFetch).mockResolvedValueOnce(json(201, { id: "x" }));
    void client.call(payThing, input).then((result) => {
      first = result;
    });
    await pass(LIMIT_MS);

    const again = await client.call(payThing, input);

    const keys = fetch.mock.calls.map(([, init]) => init?.headers.get("idempotency-key"));
    expect(first).toEqual(NO_ANSWER);
    expect(again).toEqual({ ok: true, value: { id: "x" } });
    expect(keys).toEqual([KEY, KEY]);
  });
});
