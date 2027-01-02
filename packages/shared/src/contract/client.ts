// Typed API client: calls a `defineRoute` contract, so the app and the web share one way to talk
// to the API (standards/api/http-contract.md). No I/O of its own: the caller passes `fetch`.
import type { z } from "zod";
import { type ApiError, parseApiError } from "../errors";
import { NoAnswerInTime, withinLimit } from "../within-limit";
import { plainProblem } from "./plain-problem";
import type { RouteContract } from "./route";

/**
 * How long a call waits for the token and for the answer, each, and for a refusal's body. Just over the 30 s
 * after which Cloud Run ends a request (infra/terraform/modules/api-service): change them together.
 */
const API_LIMIT_MS = 35_000;
/** How long a good answer's body may take: a big export file on a slow line. */
const BODY_LIMIT_MS = 120_000;

type ErrorBody = ApiError["error"];

/**
 * A call's answer. Expected failures are values. No `status`: nothing was sent, or no answer came
 * (in time), so a write may still have worked.
 */
export type ApiResult<T> =
  | { ok: true; value: T }
  /** `cause`: the thrown error behind a network failure or a time limit, for the app's error report. */
  | {
      ok: false;
      error: ErrorBody;
      status?: number;
      /** No API URL in config: it never left the app, so it can't have worked. */
      isUnsent?: true;
      cause?: unknown;
      /** From `Retry-After`: seconds until it is worth asking again. */
      retryAfterSeconds?: number;
    };

/** True when the API may have done the work: no answer, a 5xx, or a 200 we could not read. */
export const mayHaveWorked = ({
  status,
  error,
  isUnsent,
}: Extract<ApiResult<unknown>, { ok: false }>): boolean =>
  // The client's own check failed: nothing was sent.
  !isUnsent &&
  error.code !== "validation_failed" &&
  (status === undefined || status < 400 || status >= 500);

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
  /** Aborted when the answer or its body is too late. */
  signal: AbortSignal;
}
export interface ApiResponse {
  ok: boolean;
  status: number;
  /** Optional, so a simple fake fits. */
  headers?: { get(name: string): string | null };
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

const noAnswer = (cause: unknown): ApiResult<never> => ({
  ok: false,
  error: { code: "service_unavailable", message: "Can't reach the API" },
  cause,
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

/** Waits for one part of a call. Too late: stops the request and throws `NoAnswerInTime`. */
async function inTime<T>(
  work: Promise<T>,
  stop: AbortController,
  limitMs = API_LIMIT_MS,
): Promise<T> {
  try {
    return await withinLimit(work, limitMs);
  } catch (error) {
    if (error instanceof NoAnswerInTime) stop.abort();
    throw error;
  }
}

/** The body, or undefined when it can't be read. Throws only when it is too late. */
async function readJson(response: ApiResponse, stop: AbortController): Promise<unknown> {
  try {
    return await inTime(response.json(), stop, response.ok ? BODY_LIMIT_MS : API_LIMIT_MS);
  } catch (error) {
    if (error instanceof NoAnswerInTime) throw error;
    return undefined;
  }
}

/**
 * Only a whole number of seconds above 0. `Retry-After` may also be a date, which our API never
 * sends, and over 9 digits is no real wait.
 */
function retryAfter({ headers }: ApiResponse): { retryAfterSeconds?: number } {
  const text = headers?.get("retry-after") ?? "";
  const seconds = /^\d{1,9}$/.test(text) ? Number(text) : 0;
  return seconds > 0 ? { retryAfterSeconds: seconds } : {};
}

type Parts = { params: Record<string, unknown>; query: Record<string, unknown> | undefined };

/** Checks what we send with the route's own schemas, so a bad request never leaves the app. */
function checkInput(route: RouteContract, given: Record<string, unknown>): ApiResult<Parts> {
  for (const part of ["params", "query", "body"] as const) {
    const schema = route[part];
    if (!schema) continue;
    const parsed = schema.safeParse(given[part] ?? (part === "body" ? undefined : {}), {
      error: plainProblem,
    });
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
  signal: AbortSignal,
): ApiRequest {
  const headers = new Headers({ accept: "application/json" });
  if (token) headers.set("authorization", `Bearer ${token}`);
  if (route.idempotent) headers.set("idempotency-key", idempotencyKey);
  const request: ApiRequest = { method: route.method.toUpperCase(), headers, signal };
  // Send what the caller typed: the API parses it again (defaults and transforms are its job).
  if (route.body) {
    headers.set("content-type", "application/json");
    request.body = JSON.stringify(given.body);
  }
  return request;
}

async function readAnswer<T>(
  route: RouteContract,
  response: ApiResponse,
  stop: AbortController,
): Promise<ApiResult<T>> {
  const schema = route.response.reads ?? route.response.schema;
  if (!schema) return { ok: true, value: undefined as T };
  const parsed = schema.safeParse(await readJson(response, stop));
  if (!parsed.success) {
    return failure("internal_error", "The answer did not match the contract", response.status);
  }
  return { ok: true, value: parsed.data as T };
}

export function createApiClient(options: ApiClientOptions) {
  async function send<R extends RouteContract>(
    route: R,
    input: CallInput<R>,
  ): Promise<ApiResult<Output<R>>> {
    const { baseUrl } = options;
    if (!baseUrl) {
      const error = { code: "service_unavailable", message: "No API URL in config" };
      return { ok: false, error, isUnsent: true };
    }
    const given = input as Record<string, unknown>;
    const checked = checkInput(route, given);
    if (!checked.ok) return checked;

    const url =
      baseUrl + buildPath(route.path, checked.value.params) + buildQuery(checked.value.query);
    const stop = new AbortController();
    const token = await inTime(options.getAccessToken(), stop);
    const key = route.idempotent ? (input.idempotencyKey ?? options.newId()) : "";
    const request = buildRequest(route, given, token, key, stop.signal);
    let response: ApiResponse;
    try {
      response = await inTime(options.fetch(url, request), stop);
    } catch (cause) {
      return noAnswer(cause);
    }
    if (!response.ok) {
      if (response.status === 401) options.onUnauthorized(token);
      // The refusal is known: a body that is too late takes only its code and words.
      const body = await readJson(response, stop).catch(() => undefined);
      const error = parseApiError(body);
      return { ok: false, status: response.status, error, ...retryAfter(response) };
    }
    return readAnswer<Output<R>>(route, response, stop);
  }

  async function call<R extends RouteContract>(
    route: R,
    input: CallInput<R>,
  ): Promise<ApiResult<Output<R>>> {
    try {
      return await send(route, input);
    } catch (error) {
      if (error instanceof NoAnswerInTime) return noAnswer(error);
      throw error;
    }
  }

  return { call };
}

export type ApiClient = ReturnType<typeof createApiClient>;
