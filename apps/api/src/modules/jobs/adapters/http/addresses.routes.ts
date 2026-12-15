// HTTP side of new job address search (spec 2026-12-15-0156-address-autocomplete).
import {
  resolveAddress as resolveAddressRoute,
  suggestAddresses as suggestAddressesRoute,
} from "@jovi/shared";
import type { Context, Hono } from "hono";
import { AppError, notFound, rateLimited } from "../../../../platform/errors";
import { type AppEnv, assertCan, mountRoute } from "../../../../platform/http";
import { type Limiter, limiter, type RateLimits } from "../../../../platform/rate-limit";
import type { AddressLookupFailure } from "../../application/ports";
import type { resolveAddress } from "../../application/resolve-address";
import type { suggestAddresses } from "../../application/suggest-addresses";

export interface AddressRouteDeps {
  suggestAddresses: ReturnType<typeof suggestAddresses>;
  resolveAddress: ReturnType<typeof resolveAddress>;
}

// Each call costs Places budget (ADR 0019). 300 ms typing wait in the app keeps normal use far below.
const ADDRESS_CALLS_PER_MINUTE = 60;

/** One per-caller limit for every Places call: suggest, resolve and the job place lookup (B207). */
export const createAddressLimiter = (rateLimits: RateLimits) =>
  limiter(rateLimits, {
    name: "address_per_user",
    limit: ADDRESS_CALLS_PER_MINUTE,
    windowMs: 60_000,
  });

const mapsUnavailable = (c: Context<AppEnv>, reason: AddressLookupFailure) => {
  // not_allowed is our key or its limits: a config problem worth an alert.
  const logger = c.get("logger");
  if (reason === "not_allowed") logger.error("maps call failed", { reason });
  else logger.warn("maps call failed", { reason });
  return new AppError({
    kind: "unavailable",
    code: "maps_unavailable",
    message: "Address suggestions are not available now. Keep typing the address",
  });
};

export function mountAddressRoutes(app: Hono<AppEnv>, deps: AddressRouteDeps, perCaller: Limiter) {
  const countHit = async (userId: string) => {
    if (!(await perCaller.hit(userId))) throw rateLimited("address_per_user");
  };

  mountRoute(app, suggestAddressesRoute, async ({ caller, body, c }) => {
    assertCan(caller, body.businessId, "job.create");
    await countHit(caller.userId);
    const found = await deps.suggestAddresses(caller.userId, body.businessId, {
      text: body.text,
      sessionToken: body.sessionToken,
    });
    if (!found.ok) throw mapsUnavailable(c, found.error);
    return { suggestions: found.value };
  });

  mountRoute(app, resolveAddressRoute, async ({ caller, body, c }) => {
    assertCan(caller, body.businessId, "job.create");
    await countHit(caller.userId);
    const found = await deps.resolveAddress(caller.userId, body.businessId, {
      placeId: body.placeId,
      sessionToken: body.sessionToken,
    });
    if (!found.ok) throw mapsUnavailable(c, found.error);
    if (!found.value) throw notFound("not_found", "Not found");
    return { address: found.value };
  });
}
