import type { PermissionKey } from "@jovi/shared";
import type { MiddlewareHandler } from "hono";
import { AppError, forbidden, notFound } from "../errors";
import type { AppEnv } from "./context";
import type { Caller, TokenVerifier } from "./token";

const notSignedIn = () =>
  new AppError({ kind: "unauthorized", code: "not_signed_in", message: "Sign in first" });

/** Verifies the Bearer token and puts the caller on the request. Runs on every /v1 route. */
export function auth(verify: TokenVerifier): MiddlewareHandler<AppEnv> {
  return async (c, next) => {
    // Scheme names are case-insensitive (RFC 7235).
    const token = c.req.header("authorization")?.match(/^Bearer\s+(\S+)$/i)?.[1];
    if (!token) throw notSignedIn();
    c.set("caller", await verify(token));
    await next();
  };
}

const noBusiness = () => forbidden("no_business", "Join a business first");
const permissionDenied = () => forbidden("permission_denied", "You can't do this");

/**
 * Route gate: the caller holds the action in at least one of their businesses (8.6: deny by
 * default). Handlers then call assertCan with the business of the record they touch.
 */
export function requirePermission(key: PermissionKey): MiddlewareHandler<AppEnv> {
  return async (c, next) => {
    const caller = c.get("caller");
    if (!caller) throw notSignedIn();
    const permissionLists = Object.values(caller.businesses);
    if (permissionLists.length === 0) throw noBusiness();
    if (!permissionLists.some((keys) => keys.includes(key))) throw permissionDenied();
    await next();
  };
}

/**
 * Checks the action in the business that owns the record, or the business_id of a create body
 * (ADR 0010). Not a member: 404, so a record of another business is never confirmed to exist.
 * A member without the action: 403.
 */
export function assertCan(caller: Caller, businessId: string, key: PermissionKey): void {
  const ids = Object.keys(caller.businesses);
  if (ids.length === 0) throw noBusiness();
  if (!Object.hasOwn(caller.businesses, businessId)) {
    throw notFound("not_found", "Not found");
  }
  if (!caller.businesses[businessId]?.includes(key)) throw permissionDenied();
}
