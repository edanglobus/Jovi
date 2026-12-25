// Postgres side of FreeAtRepo: dispatch.techs_free_at (newest in migration 20261226020000).
import type { TechFreeAt } from "@jovi/shared";
import { z } from "zod";
import { type Db, utcTime as utc } from "../../../../platform/db";
import type { FreeAtRepo } from "../../application/ports";

// Only the fields the form needs; anything else in the answer is dropped.
const techRow = z
  .object({
    tech_id: z.uuid(),
    is_free: z.boolean(),
    free_until: utc.nullable(),
    takes_offers: z.boolean().nullable(),
    off_until: z.string().nullish(),
  })
  .transform(
    (t): TechFreeAt => ({
      techId: t.tech_id,
      isFree: t.is_free,
      freeUntil: t.free_until,
      takesOffers: t.takes_offers,
      ...(t.off_until && { offUntil: t.off_until }),
    }),
  );

export function createFreeAtRepo(db: Db): FreeAtRepo {
  return {
    list: (userId, { businessId, start, minutes }) =>
      db.asCaller(userId, async (query) => {
        const [row] = await query<{ answer: unknown }>(
          "select dispatch.techs_free_at($1, $2, $3) as answer",
          [businessId, start, minutes],
        );
        return z.array(techRow).parse(row?.answer);
      }),
  };
}
