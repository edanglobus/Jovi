// HTTP side of saved job filter sets (spec 2026-12-15-1025-search-extras). Own records: any
// member, their own sets only (the database keeps each person to their rows).
import {
  listSavedFilters as listSavedFiltersRoute,
  MAX_SAVED_FILTERS,
  saveFilters as saveFiltersRoute,
} from "@jovi/shared";
import type { Hono } from "hono";
import { AppError, notFound } from "../../../../platform/errors";
import { type AppEnv, assertMember, mountRoute } from "../../../../platform/http";
import type { listSavedFilters, saveFilters } from "../../application/saved-filters";

export interface SavedFiltersRouteDeps {
  listSavedFilters: ReturnType<typeof listSavedFilters>;
  saveFilters: ReturnType<typeof saveFilters>;
}

export function mountSavedFiltersRoutes(app: Hono<AppEnv>, deps: SavedFiltersRouteDeps) {
  mountRoute(app, listSavedFiltersRoute, async ({ caller, query }) => {
    assertMember(caller, query.businessId);
    const result = await deps.listSavedFilters(caller.userId, query.businessId);
    if (result.ok) return result.value;
    // Disabled since the token was made: the live membership check says no.
    throw notFound("not_found", "Not found");
  });

  mountRoute(app, saveFiltersRoute, async ({ caller, body }) => {
    assertMember(caller, body.businessId);
    const result = await deps.saveFilters(caller.userId, body);
    if (result.ok) return result.value;
    switch (result.error) {
      case "not_found":
        throw notFound("not_found", "Not found");
      case "too_many":
        throw new AppError({
          kind: "unprocessable",
          code: "too_many_saved_filters",
          message: `You keep ${MAX_SAVED_FILTERS} saved filters already. Save over one of their names`,
        });
    }
  });
}
