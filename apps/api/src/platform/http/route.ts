import { createHash } from "node:crypto";
import type { RouteContract } from "@jovi/shared";
import type { Context, Handler, Hono } from "hono";
import type { ContentfulStatusCode } from "hono/utils/http-status";
import { ZodError, z } from "zod";
import { AppError } from "../errors";
import { checkPermission, notSignedIn, wasChecked } from "./auth";
import type { AppEnv } from "./context";
import type { Caller } from "./token";

type Parsed<S> = S extends z.ZodType ? z.output<S> : undefined;

/** What a handler gets: input already parsed by the contract's schemas. */
export interface RouteInput<R extends RouteContract> {
  params: Parsed<R["params"]>;
  query: Parsed<R["query"]>;
  body: Parsed<R["body"]>;
  caller: R["access"] extends "public" ? undefined : Caller;
  idempotencyKey: R["idempotent"] extends true
    ? string
    : R["idempotent"] extends "optional"
      ? string | undefined
      : undefined;
  c: Context<AppEnv>;
}

type Answer<R extends RouteContract> = R["response"]["schema"] extends z.ZodType
  ? z.input<R["response"]["schema"]>
  : unknown; // no body: whatever the handler returns is not sent

const uuid = z.uuid();

/** Applies the route's access before any input is read. */
function guard(access: RouteContract["access"], caller: Caller | undefined) {
  if (access === "public") return caller;
  if (access === "signed_in") {
    if (!caller) throw notSignedIn();
    return caller;
  }
  return checkPermission(caller, access);
}

function readIdempotencyKey(
  c: Context<AppEnv>,
  idempotent: RouteContract["idempotent"],
): string | undefined {
  const key = c.req.header("idempotency-key");
  if (!idempotent || (idempotent === "optional" && key === undefined)) return undefined;
  if (!key || !uuid.safeParse(key).success) {
    throw new AppError({
      kind: "validation",
      code: "idempotency_key_required",
      message: "Send an Idempotency-Key header with a new UUID for each action",
    });
  }
  return key;
}

async function readJson(c: Context<AppEnv>): Promise<unknown> {
  try {
    return await c.req.json();
  } catch (error) {
    // A body-limit or other planned error keeps its own answer (413 is not a bad field).
    if (error instanceof AppError) throw error;
    // Not JSON is the caller's mistake, so it is a 400 like any other bad field.
    throw new AppError({
      kind: "validation",
      code: "validation_failed",
      message: "Send the body as JSON",
      details: [{ path: "", message: "Body must be JSON" }],
    });
  }
}

/** A zod error from the handler's own work (a DB row, say) is our bug: 500, not the caller's 400. */
async function runHandler<T>(routeId: string, work: () => T | Promise<T>): Promise<T> {
  try {
    return await work();
  } catch (error) {
    if (!(error instanceof ZodError)) throw error;
    throw new AppError({
      kind: "internal",
      code: "internal_error",
      message: `${routeId} failed to parse its own data`,
      cause: error,
    });
  }
}

/** Weak, because gzip changes the bytes on the wire but not the meaning (B179). */
const weakEtag = (json: string) => `W/"${createHash("sha256").update(json).digest("base64url")}"`;

/** Weak comparison: any listed tag equal to ours, or `*`. */
function matches(ifNoneMatch: string | undefined, etag: string): boolean {
  if (!ifNoneMatch) return false;
  const bare = (tag: string) => tag.trim().replace(/^W\//, "");
  return ifNoneMatch.split(",").some((tag) => tag.trim() === "*" || bare(tag) === bare(etag));
}

/**
 * A rarely changing read answers an ETag and a 304 on a match. Runs only after the access check,
 * the handler and the contract parse, so a 304 never skips access (B179).
 */
function revalidated(
  c: Context<AppEnv>,
  data: unknown,
  status: ContentfulStatusCode,
  cacheControl: NonNullable<RouteContract["revalidate"]>,
) {
  // Stringify once and send those bytes, so the ETag hashes exactly what goes out.
  const json = JSON.stringify(data);
  const etag = weakEtag(json);
  c.header("ETag", etag);
  c.header("Cache-Control", cacheControl);
  if (matches(c.req.header("if-none-match"), etag)) return c.body(null, 304);
  c.header("Content-Type", "application/json");
  return c.body(json, status);
}

/**
 * The only way to add a route: path, permission, input and answer all come from its contract
 * in @jovi/shared, so the code can't drift from apps/api/openapi.yaml.
 */
export function mountRoute<const R extends RouteContract>(
  app: Hono<AppEnv>,
  route: R,
  handler: (input: RouteInput<R>) => Answer<R> | Promise<Answer<R>>,
) {
  const run: Handler<AppEnv> = async (c) => {
    const caller = guard(route.access, c.get("caller"));
    const idempotencyKey = readIdempotencyKey(c, route.idempotent);
    const input = {
      params: route.params?.parse(c.req.param()),
      query: route.query?.parse(c.req.query()),
      body: route.body ? route.body.parse(await readJson(c)) : undefined,
      caller,
      idempotencyKey,
      c,
    } as RouteInput<R>;

    const answer = await runHandler(route.id, () => handler(input));
    // A handler that touched no business is a bug (ADR 0010): fail before anything is sent. This
    // runs after the handler, so it holds back the data, not a write: the scan in
    // record-checks.test.ts is the real enforcement, so check before any side effect.
    if (caller && !route.noBusinessCheck && !wasChecked(caller)) {
      throw new AppError({
        kind: "internal",
        code: "internal_error",
        message: `${route.id} did not check the caller in a business (assertCan or assertMember)`,
      });
    }
    const { status, schema } = route.response;
    // no-store unless the contract marks a rarely changing read (never money or permissions);
    // a marked read with people's details still says no-store: the browser then sends no ETag
    // back, only a client that keeps the tag itself gets the 304.
    if (!route.revalidate) c.header("Cache-Control", "no-store");
    if (!schema) return c.body(null, status);
    // Parsing drops fields the contract doesn't name, so nothing leaks by accident.
    const parsed = schema.safeParse(answer);
    if (!parsed.success) {
      throw new AppError({
        kind: "internal",
        code: "internal_error",
        message: `${route.id} answered outside its contract`,
        cause: parsed.error,
      });
    }
    if (route.revalidate) {
      return revalidated(c, parsed.data, status as ContentfulStatusCode, route.revalidate);
    }
    return c.json(parsed.data, status as ContentfulStatusCode);
  };

  app.on(route.method.toUpperCase(), toHonoPath(route.path), run);
}

/** /v1/jobs/{jobId} -> /v1/jobs/:jobId */
export const toHonoPath = (path: string) => path.replace(/\{(\w+)\}/g, ":$1");
