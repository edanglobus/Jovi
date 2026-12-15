// Postgres side of BusinessDetailsRepo: identity.business_details and identity.update_business
// (migration 20261215003000).
import type { BusinessDetails } from "@jovi/shared";
import { z } from "zod";
import type { Db } from "../../../../platform/db";
import type {
  BusinessDetailsOutcome,
  BusinessDetailsRepo,
  UpdateBusinessOutcome,
} from "../../application/ports";

const detailsRow = z
  .object({ id: z.string(), name: z.string(), phone: z.string().nullable(), time_zone: z.string() })
  .transform(
    (b): BusinessDetails => ({ id: b.id, name: b.name, phone: b.phone, timeZone: b.time_zone }),
  );

const detailsAnswer: z.ZodType<BusinessDetailsOutcome> = z.discriminatedUnion("outcome", [
  z.object({ outcome: z.literal("found"), business: detailsRow }),
  z.object({ outcome: z.literal("not_found") }),
]);

const updateAnswer: z.ZodType<UpdateBusinessOutcome> = z.discriminatedUnion("outcome", [
  z.object({ outcome: z.literal("updated"), business: detailsRow }),
  z.object({ outcome: z.enum(["not_found", "unknown_time_zone"]) }),
]);

export function createBusinessDetailsRepo(db: Db): BusinessDetailsRepo {
  return {
    details: (userId, businessId) =>
      db.asCaller(userId, async (query) => {
        const [row] = await query<{ answer: unknown }>(
          "select identity.business_details($1) as answer",
          [businessId],
        );
        return detailsAnswer.parse(row?.answer);
      }),
    update: (userId, businessId, change) =>
      db.asCaller(userId, async (query) => {
        // null name or time zone keeps it; the flag tells "clear the phone" from "keep it".
        const [row] = await query<{ answer: unknown }>(
          "select identity.update_business($1, $2, $3, $4, $5) as answer",
          [
            businessId,
            change.name ?? null,
            change.phone ?? null,
            change.phone === null,
            change.timeZone ?? null,
          ],
        );
        return updateAnswer.parse(row?.answer);
      }),
  };
}
