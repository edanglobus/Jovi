// Postgres side of SavedFiltersRepo: jobs.list_saved_filters and jobs.save_filters (B153).
import { type SavedFilter, savedJobFiltersSchema } from "@jovi/shared";
import { z } from "zod";
import type { Db } from "../../../../platform/db";
import type { SavedFiltersRepo } from "../../application/ports";

const savedRow = z
  .object({
    id: z.uuid(),
    business_id: z.uuid(),
    name: z.string(),
    filters: savedJobFiltersSchema,
    updated_at: z.string(),
  })
  .transform(
    (r): SavedFilter => ({
      id: r.id,
      businessId: r.business_id,
      name: r.name,
      filters: r.filters,
      // Postgres answers "+00:00" and microseconds; the contract speaks ISO with Z.
      updatedAt: new Date(r.updated_at).toISOString(),
    }),
  );

const listAnswer = z.discriminatedUnion("outcome", [
  z
    .object({ outcome: z.literal("ok"), saved_filters: z.array(savedRow) })
    .transform((v) => ({ outcome: "ok" as const, savedFilters: v.saved_filters })),
  z.object({ outcome: z.literal("not_found") }),
]);

const saveAnswer = z.discriminatedUnion("outcome", [
  z
    .object({ outcome: z.literal("ok"), saved_filter: savedRow })
    .transform((v) => ({ outcome: "ok" as const, savedFilter: v.saved_filter })),
  z.object({ outcome: z.enum(["not_found", "too_many"]) }),
]);

export function createSavedFiltersRepo(db: Db): SavedFiltersRepo {
  return {
    list: (userId, businessId) =>
      db.asCaller(userId, async (query) => {
        const [row] = await query<{ answer: unknown }>(
          "select jobs.list_saved_filters($1) as answer",
          [businessId],
        );
        return listAnswer.parse(row?.answer);
      }),
    save: (userId, businessId, name, filters) =>
      db.asCaller(userId, async (query) => {
        const [row] = await query<{ answer: unknown }>(
          "select jobs.save_filters($1, $2, $3::text::jsonb) as answer",
          [businessId, name, JSON.stringify(filters)],
        );
        return saveAnswer.parse(row?.answer);
      }),
  };
}
