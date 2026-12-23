import type { PermissionKey } from "@jovi/shared";
import type { MiddlewareHandler } from "hono";
import { AppError, forbidden, notFound, permissionDenied } from "../errors";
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
    const caller = await verify(token);
    if (caller.businessesTruncated) {
      // Ids and counts only (logging standard): no phone, name, token or business ids.
      c.get("logger").warn("token left out businesses", {
        userId: caller.userId,
        businessCount: Object.keys(caller.businesses).length,
      });
    }
    // A new object per request. The token rides along for Storage links signed as the caller
    // (B170), not enumerable, so a log line or JSON answer of the caller never holds it.
    c.set(
      "caller",
      Object.defineProperty({ ...caller }, "accessToken", { value: token, enumerable: false }),
    );
    await next();
  };
}

// Callers whose business was checked in this request (B40): mountRoute fails a handler that
// finishes without one. The caller object is made per request, so this never leaks across them.
const checkedCallers = new WeakSet<Caller>();
export const wasChecked = (caller: Caller) => checkedCallers.has(caller);

const noBusiness = () => forbidden("no_business", "Join a business first");

/** One action, or a list: any one of them is enough (B435). */
type AnyOf = PermissionKey | readonly PermissionKey[];
const holdsOne = (held: readonly PermissionKey[] | undefined, wanted: AnyOf) =>
  [wanted].flat().some((key) => held?.includes(key));

/**
 * Route gate: the caller holds the action in at least one of their businesses (8.6: deny by
 * default). Handlers then call assertCan with the business of the record they touch.
 */
export function checkPermission(caller: Caller | undefined, key: AnyOf): Caller {
  if (!caller) throw notSignedIn();
  const permissionLists = Object.values(caller.businesses);
  if (permissionLists.length === 0) throw noBusiness();
  if (!permissionLists.some((keys) => holdsOne(keys, key))) throw permissionDenied();
  return caller;
}

/** The same gate as middleware, for routes outside mountRoute (tests). */
export function requirePermission(key: PermissionKey): MiddlewareHandler<AppEnv> {
  return async (c, next) => {
    checkPermission(c.get("caller"), key);
    await next();
  };
}

/**
 * Checks the action in the business that owns the record, or the business_id of a create body
 * (ADR 0010). Not a member: 404, so a record of another business is never confirmed to exist.
 * A member without the action: 403.
 */
export function assertCan(caller: Caller, businessId: string, key: AnyOf): void {
  if (Object.keys(caller.businesses).length === 0) throw noBusiness();
  assertMember(caller, businessId);
  if (!holdsOne(caller.businesses[businessId], key)) throw permissionDenied();
}

/** For the caller's own records (notifications, settings): any member, any role. Not one: 404. */
export function assertMember(caller: Caller, businessId: string): void {
  if (!Object.hasOwn(caller.businesses, businessId)) {
    throw notFound("not_found", "Not found");
  }
  checkedCallers.add(caller);
}
