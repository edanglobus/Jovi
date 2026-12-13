import type { PermissionKey } from "@jovi/shared";
import type { MiddlewareHandler } from "hono";
import { AppError, forbidden } from "../errors";
import type { AppEnv } from "./context";
import type { Caller, TokenVerifier } from "./token";

export const notSignedIn = () =>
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

/** Throws unless the caller holds the action (8.6: deny by default). */
export function checkPermission(caller: Caller | undefined, key: PermissionKey): Caller {
  if (!caller) throw notSignedIn();
  if (!caller.businessId) throw forbidden("no_business", "Pick a business first");
  if (!caller.permissions.includes(key)) {
    throw forbidden("permission_denied", "You can't do this");
  }
  return caller;
}

/** Lets the route run only for callers whose token holds the action. */
export function requirePermission(key: PermissionKey): MiddlewareHandler<AppEnv> {
  return async (c, next) => {
    checkPermission(c.get("caller"), key);
    await next();
  };
}
