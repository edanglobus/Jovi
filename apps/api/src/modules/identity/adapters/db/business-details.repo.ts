// Postgres side of BusinessDetailsRepo: identity.business_details and identity.update_business
// (migration 20261215003000), and of BusinessTimeZoneRepo: identity.member_time_zone (B164).
import type { BusinessAddress, BusinessDetails } from "@jovi/shared";
import { z } from "zod";
import type { Db } from "../../../../platform/db";
import type {
  BusinessAddressChange,
  BusinessDetailsOutcome,
  BusinessDetailsRepo,
  BusinessTimeZoneRepo,
  UpdateBusinessOutcome,
} from "../../application/ports";

const addressRow = z
  .object({
    street: z.string(),
    unit: z.string().nullable(),
    city: z.string(),
    region: z.string(),
    postal_code: z.string(),
    country: z.string(),
  })
  .transform(({ postal_code, ...rest }): BusinessAddress => ({ ...rest, postalCode: postal_code }));

const detailsRow = z
  .object({
    id: z.string(),
    name: z.string(),
    phone: z.string().nullable(),
    address: addressRow.nullable(),
    time_zone: z.string(),
  })
  .transform(
    (b): BusinessDetails => ({
      id: b.id,
      name: b.name,
      phone: b.phone,
      address: b.address,
      timeZone: b.time_zone,
    }),
  );

const detailsAnswer: z.ZodType<BusinessDetailsOutcome> = z.discriminatedUnion("outcome", [
  z.object({ outcome: z.literal("found"), business: detailsRow }),
  z.object({ outcome: z.literal("not_found") }),
]);

const updateAnswer: z.ZodType<UpdateBusinessOutcome> = z.discriminatedUnion("outcome", [
  z.object({ outcome: z.literal("updated"), business: detailsRow }),
  z.object({
    outcome: z.enum(["not_found", "unknown_time_zone", "invalid_name", "invalid_address"]),
  }),
]);

// jsonb in the database's names for the parts; a left out unit is null.
const addressParam = (a: BusinessAddressChange) =>
  JSON.stringify({
    street: a.street,
    unit: a.unit ?? null,
    city: a.city,
    region: a.region,
    postal_code: a.postalCode,
    country: a.country,
  });

export function createBusinessDetailsRepo(db: Db): BusinessDetailsRepo & BusinessTimeZoneRepo {
  return {
    timeZone: (userId, businessId) =>
      db.asCaller(userId, async (query) => {
        const [row] = await query<{ time_zone: unknown }>(
          "select identity.member_time_zone($1) as time_zone",
          [businessId],
        );
        return z
          .string()
          .nullable()
          .parse(row?.time_zone ?? null);
      }),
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
        // null keeps a field; the flags tell "clear the phone or address" from "keep it". The
        // address goes as text: a string bound to a jsonb param is read as one JSON string.
        const [row] = await query<{ answer: unknown }>(
          "select identity.update_business($1, $2, $3, $4, $5, $6::text::jsonb, $7) as answer",
          [
            businessId,
            change.name ?? null,
            change.phone ?? null,
            change.phone === null,
            change.timeZone ?? null,
            change.address ? addressParam(change.address) : null,
            change.address === null,
          ],
        );
        return updateAnswer.parse(row?.answer);
      }),
  };
}
