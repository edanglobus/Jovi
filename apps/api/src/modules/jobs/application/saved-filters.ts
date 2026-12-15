// Saved job filter sets (B153, F10 "Saved filters"): the caller's own records in one business.
// The database keeps the rules: same name replaces, at most MAX_SAVED_FILTERS, own rows only.
import { err, ok, type Result, type SavedFilter, type SavedJobFilters } from "@jovi/shared";
import type { SavedFiltersRepo } from "./ports";

export type SavedFiltersError = "not_found" | "too_many";

export const listSavedFilters =
  ({ savedFilters }: { savedFilters: SavedFiltersRepo }) =>
  async (
    userId: string,
    businessId: string,
  ): Promise<Result<{ savedFilters: SavedFilter[] }, "not_found">> => {
    const listed = await savedFilters.list(userId, businessId);
    return listed.outcome === "ok" ? ok({ savedFilters: listed.savedFilters }) : err("not_found");
  };

export const saveFilters =
  ({ savedFilters }: { savedFilters: SavedFiltersRepo }) =>
  async (
    userId: string,
    input: { businessId: string; name: string; filters: SavedJobFilters },
  ): Promise<Result<{ savedFilter: SavedFilter }, SavedFiltersError>> => {
    const saved = await savedFilters.save(userId, input.businessId, input.name, input.filters);
    return saved.outcome === "ok" ? ok({ savedFilter: saved.savedFilter }) : err(saved.outcome);
  };
