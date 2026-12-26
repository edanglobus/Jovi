// HTTP side of the Google review link search (spec 2026-12-20-2025-google-review-link, B295).
import { suggestBusinessPlaces as suggestBusinessPlacesRoute } from "@jovi/shared";
import type { Hono } from "hono";
import { AppError, rateLimited } from "../../../../platform/errors";
import { type AppEnv, assertCan, mountRoute } from "../../../../platform/http";
import type { Limiter } from "../../../../platform/rate-limit";
import { addressSearchOff, featureOff } from "../../../billing";
import type { suggestBusinessPlaces } from "../../application/business-places";

export interface BusinessPlaceRouteDeps {
  suggestBusinessPlaces: ReturnType<typeof suggestBusinessPlaces>;
  /** The per-caller Places limit, shared with address search (`address_per_user`). */
  placesLimit: Limiter;
}

export function mountBusinessPlaceRoutes(app: Hono<AppEnv>, deps: BusinessPlaceRouteDeps) {
  mountRoute(app, suggestBusinessPlacesRoute, async ({ caller, params, body, c }) => {
    assertCan(caller, params.businessId, "business.manage");
    if (!(await deps.placesLimit.hit(caller.userId))) throw rateLimited("address_per_user");
    const found = await deps.suggestBusinessPlaces(caller.userId, params.businessId, body);
    if (found.ok) return { suggestions: found.value };
    if (found.error === "not_in_plan") throw featureOff();
    if (found.error === "search_off") throw addressSearchOff();
    // Only the reason: never the typed text, token or a place (personal or billing data).
    const logger = c.get("logger");
    if (found.error === "not_allowed") logger.error("maps call failed", { reason: found.error });
    else logger.warn("maps call failed", { reason: found.error });
    throw new AppError({
      kind: "unavailable",
      code: "maps_unavailable",
      message: "Google search is not available now. Try again later",
    });
  });
}
