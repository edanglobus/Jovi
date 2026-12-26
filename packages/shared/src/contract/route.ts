// The API contract: every route is written down here first, then built in apps/api.
// See agent-os/standards/api/http-contract.md.
import { z } from "zod";
import type { PermissionKey } from "../permissions";

export type HttpMethod = "get" | "post" | "put" | "patch" | "delete";

/**
 * Who may call: anyone, any signed-in person, or only callers holding one action. A list means any
 * one of these actions (B435).
 */
export type RouteAccess = "public" | "signed_in" | PermissionKey | readonly PermissionKey[];

export interface RouteError {
  /** 403 here only for a `"signed_in"` route whose database check can refuse (permission routes get it from `errorsOf`). */
  status: 400 | 403 | 404 | 409 | 422 | 429 | 503;
  code: string;
  /** When the caller gets it, in plain words. */
  when: string;
}

export interface RouteContract {
  /** operationId, camelCase verb + noun: getJob, listJobs, closeJob. */
  id: string;
  method: HttpMethod;
  /** OpenAPI style: /v1/jobs/{jobId}. */
  path: string;
  /** The module that owns the route. */
  tag: string;
  summary: string;
  access: RouteAccess;
  /**
   * Why the handler needs no assertCan or assertMember (ADR 0010). Every other signed-in route
   * must check the caller in the record's business, or the API answers 500 (B40).
   */
  noBusinessCheck?: string;
  /**
   * Money and other once-only actions: the caller sends an Idempotency-Key UUID. `optional`: a call
   * with no key still works, for apps installed before the route took one (B698).
   */
  idempotent?: boolean | "optional";
  /**
   * Rarely changes: weak ETag, 304 on a match (get routes only, never money or permissions). The
   * value is the Cache-Control sent: `no-store` when the answer holds people's names, phones or
   * an address, so a shared computer's browser keeps none of it on disk after log out. Then the
   * browser keeps no ETag either: only a client that keeps the tag itself gets the 304 (B179).
   */
  revalidate?: "private, no-cache" | "no-store";
  params?: z.ZodObject;
  query?: z.ZodObject;
  body?: z.ZodType;
  /**
   * `schema`: what the API may send. `reads`: what the apps' client takes instead, when an older
   * app must live with a newer answer (B511). The API and openapi.yaml never use `reads`.
   */
  response: { status: 200 | 201 | 202 | 204; schema?: z.ZodType; reads?: z.ZodType };
  errors?: readonly RouteError[];
}

/**
 * Biggest request body /v1 takes. The API speaks JSON only (photos go to storage with a signed
 * link) and the biggest V0 body is a few KiB, so more is a mistake or an attack (B47).
 */
export const MAX_BODY_BYTES = 256 * 1024;

/** Keeps the literal types of a route so handlers get typed input and output. */
export const defineRoute = <const R extends RouteContract>(route: R): R => route;

/** Query of every list route. Cursor paging, never page numbers (rows move while you page). */
export const pageQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(25),
  cursor: z.string().min(1).optional(),
});

/** Answer of every list route. nextCursor is null on the last page. */
export const pageOf = <T extends z.ZodType>(item: T) =>
  z.object({ items: z.array(item), nextCursor: z.string().nullable() });

const SEGMENT = /^([a-z0-9]+(-[a-z0-9]+)*|\{[a-z][a-zA-Z0-9]*\})$/;

/** Where a route lives and how its path is spelled. */
function pathProblems(route: RouteContract): string[] {
  const problems: string[] = [];
  const underV1 = route.path.startsWith("/v1/");
  if (route.access === "public" && underV1) {
    problems.push(`${route.id}: a public route must be outside /v1 (auth runs on all of /v1)`);
  }
  if (route.access !== "public" && !underV1) {
    problems.push(`${route.id}: a route that needs sign-in must be under /v1`);
  }
  for (const segment of route.path.split("/").slice(1)) {
    if (!SEGMENT.test(segment)) {
      problems.push(
        `${route.id}: path segment "${segment}" must be kebab-case or a {camelCase} param`,
      );
    }
  }
  return problems;
}

/** Every {param} in the path has a params schema key, and the other way round. */
function paramProblems(route: RouteContract): string[] {
  const inPath = [...route.path.matchAll(/\{(\w+)\}/g)].map((match) => match[1] ?? "");
  const inSchema = Object.keys(route.params?.shape ?? {});
  return [
    ...inPath
      .filter((name) => !inSchema.includes(name))
      .map((name) => `${route.id}: {${name}} has no params schema`),
    ...inSchema
      .filter((name) => !inPath.includes(name))
      .map((name) => `${route.id}: params.${name} is not in the path`),
  ];
}

/** Breaks of the contract rules. CI keeps this list empty. */
export function contractProblems(routes: readonly RouteContract[]): string[] {
  const problems: string[] = [];
  const ids = new Set<string>();
  const keys = new Set<string>();
  for (const route of routes) {
    const key = `${route.method.toUpperCase()} ${route.path}`;
    if (ids.has(route.id)) problems.push(`${route.id}: id is used twice`);
    else if (keys.has(key)) problems.push(`${route.id}: ${key} is used twice`);
    ids.add(route.id);
    keys.add(key);
    problems.push(...pathProblems(route), ...paramProblems(route));
    if (route.revalidate && route.method !== "get") {
      problems.push(`${route.id}: revalidate is only for get routes`);
    }
  }
  return problems;
}
