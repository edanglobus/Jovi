// Typed API client: calls a `defineRoute` contract, so the app and the web share one way to talk
// to the API (standards/api/http-contract.md). No I/O of its own: the caller passes `fetch`.
import type { z } from "zod";
import { type ApiError, parseApiError } from "../errors";
import type { RouteContract } from "./route";

type ErrorBody = ApiError["error"];

/** A call's answer. Expected failures are values; `status` is missing when nothing was sent. */
export type ApiResult<T> =
  | { ok: true; value: T }
  /** `cause`: the thrown error behind a network failure, for the app's error report. */
  | { ok: false; error: ErrorBody; status?: number; cause?: unknown };

type Input<S> = S extends z.ZodType ? z.input<S> : never;
type Output<R extends RouteContract> = R["response"] extends { reads: infer S extends z.ZodType }
  ? z.output<S>
  : R["response"]["schema"] extends z.ZodType
    ? z.output<R["response"]["schema"]>
    : undefined;

/** What a call needs: only the parts the route has. */
export type CallInput<R extends RouteContract> = (R["params"] extends z.ZodType
  ? { params: Input<R["params"]> }
  : { params?: never }) &
  (R["query"] extends z.ZodType ? { query?: Input<R["query"]> } : { query?: never }) &
  (R["body"] extends z.ZodType ? { body: Input<R["body"]> } : { body?: never }) & {
    /** Once-only routes: pass the key of the first try when you retry, so the API answers once. */
    idempotencyKey?: string;
  };

/** The parts of fetch the client uses, so any fetch (browser, React Native, Node) fits. */
export interface ApiRequest {
  method: string;
  headers: Headers;
  body?: string;
}
export interface ApiResponse {
  ok: boolean;
  status: number;
  json(): Promise<unknown>;
}

export interface ApiClientOptions {
  /** From config. Not set: no call leaves the app (deny by default). */
  baseUrl: string | undefined;
  fetch: (url: string, init: ApiRequest) => Promise<ApiResponse>;
  /** The signed-in person's access token, or null. */
  getAccessToken: () => Promise<string | null>;
  /** Called on 401 with the token that was sent (null: none), so the app signs out that session. */
  onUnauthorized: (sentToken: string | null) => void;
  /** A new UUID for Idempotency-Key. Passed in: React Native has no global crypto.randomUUID. */
  newId: () => string;
}

const failure = (code: string, message: string, status?: number): ApiResult<never> => ({
  ok: false,
  error: { code, message },
  ...(status === undefined ? {} : { status }),
});

function toIssues(error: z.ZodError) {
  return error.issues.map((issue) => ({ path: issue.path.join("."), message: issue.message }));
}

function buildPath(path: string, params: Record<string, unknown>): string {
  return path.replace(/\{(\w+)\}/g, (_, name: string) => encodeURIComponent(String(params[name])));
}

function buildQuery(query: Record<string, unknown> | undefined): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(query ?? {})) {
    if (value !== undefined && value !== null) search.set(key, String(value));
  }
  const text = search.toString();
  return text === "" ? "" : `?${text}`;
}

async function readJson(response: ApiResponse): Promise<unknown> {
  try {
    return await response.json();
  } catch {
    return undefined;
  }
}

type Parts = { params: Record<string, unknown>; query: Record<string, unknown> | undefined };

/** Checks what we send with the route's own schemas, so a bad request never leaves the app. */
function checkInput(route: RouteContract, given: Record<string, unknown>): ApiResult<Parts> {
  for (const part of ["params", "query", "body"] as const) {
    const schema = route[part];
    if (!schema) continue;
    const parsed = schema.safeParse(given[part] ?? (part === "body" ? undefined : {}));
    if (!parsed.success) {
      const error = { code: "validation_failed", message: "Check the fields" };
      return { ok: false, error: { ...error, details: toIssues(parsed.error) } };
    }
  }
  return {
    ok: true,
    value: {
      params: (given.params ?? {}) as Record<string, unknown>,
      query: given.query as Record<string, unknown> | undefined,
    },
  };
}

function buildRequest(
  route: RouteContract,
  given: Record<string, unknown>,
  token: string | null,
  idempotencyKey: string,
): ApiRequest {
  const headers = new Headers({ accept: "application/json" });
  if (token) headers.set("authorization", `Bearer ${token}`);
  if (route.idempotent) headers.set("idempotency-key", idempotencyKey);
  const request: ApiRequest = { method: route.method.toUpperCase(), headers };
  // Send what the caller typed: the API parses it again (defaults and transforms are its job).
  if (route.body) {
    headers.set("content-type", "application/json");
    request.body = JSON.stringify(given.body);
  }
  return request;
}

async function readAnswer<T>(route: RouteContract, response: ApiResponse): Promise<ApiResult<T>> {
  const schema = route.response.reads ?? route.response.schema;
  if (!schema) return { ok: true, value: undefined as T };
  const parsed = schema.safeParse(await readJson(response));
  if (!parsed.success) {
    return failure("internal_error", "The answer did not match the contract", response.status);
  }
  return { ok: true, value: parsed.data as T };
}

export function createApiClient(options: ApiClientOptions) {
  async function call<R extends RouteContract>(
    route: R,
    input: CallInput<R>,
  ): Promise<ApiResult<Output<R>>> {
    const { baseUrl } = options;
    if (!baseUrl) return failure("service_unavailable", "No API URL in config");
    const given = input as Record<string, unknown>;
    const checked = checkInput(route, given);
    if (!checked.ok) return checked;

    const url =
      baseUrl + buildPath(route.path, checked.value.params) + buildQuery(checked.value.query);
    const token = await options.getAccessToken();
    const key = route.idempotent ? (input.idempotencyKey ?? options.newId()) : "";
    const request = buildRequest(route, given, token, key);
    let response: ApiResponse;
    try {
      response = await options.fetch(url, request);
    } catch (cause) {
      return {
        ok: false,
        error: { code: "service_unavailable", message: "Can't reach the API" },
        cause,
      };
    }
    if (!response.ok) {
      if (response.status === 401) options.onUnauthorized(token);
      return { ok: false, status: response.status, error: parseApiError(await readJson(response)) };
    }
    return readAnswer<Output<R>>(route, response);
  }

  return { call };
}

export type ApiClient = ReturnType<typeof createApiClient>;
