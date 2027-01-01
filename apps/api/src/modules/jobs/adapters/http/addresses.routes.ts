// HTTP side of new job address search (spec 2026-12-15-0156-address-autocomplete).
import {
  resolveAddress as resolveAddressRoute,
  suggestAddresses as suggestAddressesRoute,
} from "@jovi/shared";
import type { Context, Hono } from "hono";
import { AppError, notFound, rateLimited } from "../../../../platform/errors";
import { type AppEnv, assertCan, mountRoute } from "../../../../platform/http";
import type { Limiter } from "../../../../platform/rate-limit";
import { addressSearchOff, featureOff } from "../../../billing";
import type { AddressLookupFailure } from "../../application/ports";
import type { resolveAddress } from "../../application/resolve-address";
import type { suggestAddresses } from "../../application/suggest-addresses";

export interface AddressRouteDeps {
  suggestAddresses: ReturnType<typeof suggestAddresses>;
  resolveAddress: ReturnType<typeof resolveAddress>;
}

const lookupFailed = (c: Context<AppEnv>, reason: AddressLookupFailure) => {
  if (reason === "not_in_plan") return featureOff();
  if (reason === "search_off") return addressSearchOff();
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
    assertCan(caller, body.businessId, ["job.create", "job.add_own"]);
    await countHit(caller.userId);
    const found = await deps.suggestAddresses(caller.userId, body.businessId, {
      text: body.text,
      sessionToken: body.sessionToken,
    });
    if (!found.ok) throw lookupFailed(c, found.error);
    return { suggestions: found.value };
  });

  mountRoute(app, resolveAddressRoute, async ({ caller, body, c }) => {
    assertCan(caller, body.businessId, ["job.create", "job.add_own"]);
    await countHit(caller.userId);
    const found = await deps.resolveAddress(caller.userId, body.businessId, {
      placeId: body.placeId,
      sessionToken: body.sessionToken,
      language: body.language,
    });
    if (!found.ok) throw lookupFailed(c, found.error);
    if (!found.value) throw notFound("not_found", "Not found");
    return { address: found.value };
  });
}
