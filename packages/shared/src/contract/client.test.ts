import { describe, expect, it, vi } from "vitest";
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
  body: z.object({ amountCents: z.int().min(0) }),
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
