// Postgres side of BusinessesRepo: one call to identity.create_business (migration 20261213190000).
import type { Business } from "@jovi/shared";
import { z } from "zod";
import type { Db } from "../../../../platform/db";
import type { BusinessesRepo, CreateBusinessOutcome } from "../../application/ports";

export const businessRow = z
  .object({
    id: z.string(),
    name: z.string(),
    time_zone: z.string(),
    default_tech_percent: z.int(),
  })
  .transform(
    (b): Business => ({
      id: b.id,
      name: b.name,
      timeZone: b.time_zone,
      defaultTechPercent: b.default_tech_percent,
    }),
  );

const answerSchema: z.ZodType<CreateBusinessOutcome> = z.discriminatedUnion("outcome", [
  z.object({ outcome: z.enum(["created", "existing"]), business: businessRow }),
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
          "select identity.create_business($1, $2, $3, $4::smallint) as answer",
          [business.id, business.name, business.timeZone, business.defaultTechPercent],
        );
        return answerSchema.parse(row?.answer);
      }),
  };
}
