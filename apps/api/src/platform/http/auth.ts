import type { PermissionKey } from "@jovi/shared";
import type { MiddlewareHandler } from "hono";
import { AppError, forbidden } from "../errors";
import type { AppEnv } from "./context";
import type { TokenVerifier } from "./token";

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

/** Lets the route run only for callers whose token holds the action (8.6: deny by default). */
export function requirePermission(key: PermissionKey): MiddlewareHandler<AppEnv> {
  return async (c, next) => {
    const caller = c.get("caller");
    if (!caller) throw notSignedIn();
    if (!caller.businessId) throw forbidden("no_business", "Pick a business first");
    if (!caller.permissions.includes(key)) {
      throw forbidden("permission_denied", "You can't do this");
    }
    await next();
  };
}
