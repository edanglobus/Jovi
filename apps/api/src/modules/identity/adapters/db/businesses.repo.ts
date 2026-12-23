// Postgres side of BusinessesRepo: one call to identity.create_business (migration 20261224030000).
import { type Business, tradePackKeys } from "@jovi/shared";
import { z } from "zod";
import type { Db } from "../../../../platform/db";
import type { BusinessesRepo, CreateBusinessOutcome } from "../../application/ports";

const businessColumns = z.object({
  id: z.string(),
  name: z.string(),
  time_zone: z.string(),
  default_tech_percent: z.int(),
});
const toBusiness = (b: z.infer<typeof businessColumns>): Business => ({
  id: b.id,
  name: b.name,
  timeZone: b.time_zone,
  defaultTechPercent: b.default_tech_percent,
});
export const businessRow = businessColumns.transform(toBusiness);

/** Null: not known. So is a trade only a later version has. */
export const savedTrade = z.enum(tradePackKeys).nullable().catch(null);

const answerSchema: z.ZodType<CreateBusinessOutcome> = z.discriminatedUnion("outcome", [
  z
    .object({
      outcome: z.enum(["created", "existing"]),
      business: businessColumns.extend({ trade: savedTrade }),
    })
    .transform(({ outcome, business }) => ({
      outcome,
      business: toBusiness(business),
      trade: business.trade,
    })),
  z.object({
    outcome: z.enum([
      "id_taken",
      "phone_not_verified",
      "unknown_time_zone",
      "business_limit_reached",
      "phone_taken",
    ]),
  }),
]);

export function createBusinessesRepo(db: Db): BusinessesRepo {
  return {
    create: (userId, business) =>
      db.asCaller(userId, async (query) => {
        const [row] = await query<{ answer: unknown }>(
          "select identity.create_business($1, $2, $3, $4::smallint, $5) as answer",
          [
            business.id,
            business.name,
            business.timeZone,
            business.defaultTechPercent,
            business.tradePack,
          ],
        );
        return answerSchema.parse(row?.answer);
      }),
  };
}
