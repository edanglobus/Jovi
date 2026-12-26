// Postgres side of BusinessDetailsRepo: identity.business_details and identity.update_business
// (migrations 20261215003000, B295 google place, B195 settle-up day, B537 setup answers, B487 tax rate), of BusinessTimeZoneRepo: identity.member_time_zone (B164),
// of BusinessTaxRateRepo: identity.business_tax_rate (B597),
// and of BusinessManageCheck: identity.check_business_manage (B295).
import { type BusinessAddress, type BusinessDetails, nextSettleUpOn } from "@jovi/shared";
import { z } from "zod";
import type { Db } from "../../../../platform/db";
import type {
  BusinessAddressChange,
  BusinessDetailsOutcome,
  BusinessDetailsRepo,
  BusinessManageCheck,
  BusinessTaxRateOutcome,
  BusinessTaxRateRepo,
  BusinessTimeZoneRepo,
  UpdateBusinessOutcome,
} from "../../application/ports";
import { savedTrade } from "./businesses.repo";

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

// B295: the review link's place; name and address are display text only.
const googlePlaceRow = z
  .object({ place_id: z.string(), name: z.string(), address: z.string().nullable() })
  .transform(({ place_id, name, address }) => ({ placeId: place_id, name, address }));

const detailsRow = z
  .object({
    id: z.string(),
    name: z.string(),
    phone: z.string().nullable(),
    address: addressRow.nullable(),
    time_zone: z.string(),
    google_place: googlePlaceRow.nullable(),
    settle_up_weekday: z.int(),
    trade: savedTrade,
    works_alone: z.boolean().nullable(),
    tax_basis_points: z.int().nullish(),
    tech_shares_tax: z.boolean(),
  })
  .transform(
    (b): BusinessDetails => ({
      id: b.id,
      name: b.name,
      phone: b.phone,
      address: b.address,
      timeZone: b.time_zone,
      googlePlace: b.google_place,
      // B195: the API decides the date, from the clock in the business zone.
      settleUp: {
        weekday: b.settle_up_weekday,
        nextOn: nextSettleUpOn(b.settle_up_weekday, new Date(), b.time_zone),
      },
      // B537: left out while not known.
      ...(b.trade !== null && { trade: b.trade }),
      ...(b.works_alone !== null && { worksAlone: b.works_alone }),
      // B487: left out while none is saved.
      ...(typeof b.tax_basis_points === "number" && { taxBasisPoints: b.tax_basis_points }),
      techSharesTax: b.tech_shares_tax,
    }),
  );

const detailsAnswer: z.ZodType<BusinessDetailsOutcome> = z.discriminatedUnion("outcome", [
  z.object({ outcome: z.literal("found"), business: detailsRow }),
  z.object({ outcome: z.literal("not_found") }),
]);

const updateAnswer: z.ZodType<UpdateBusinessOutcome> = z.discriminatedUnion("outcome", [
  z.object({ outcome: z.literal("updated"), business: detailsRow }),
  z.object({
    outcome: z.enum([
      "not_found",
      "unknown_time_zone",
      "invalid_name",
      "invalid_address",
      "invalid_google_place",
      "invalid_tax_rate",
    ]),
  }),
]);

const taxRateAnswer: z.ZodType<BusinessTaxRateOutcome> = z.discriminatedUnion("outcome", [
  z
    .object({ outcome: z.literal("found"), tax_basis_points: z.int().nullable() })
    .transform(({ outcome, tax_basis_points }) => ({ outcome, taxBasisPoints: tax_basis_points })),
  z.object({ outcome: z.literal("not_found") }),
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

export function createBusinessDetailsRepo(
  db: Db,
): BusinessDetailsRepo & BusinessTimeZoneRepo & BusinessTaxRateRepo {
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
    taxRate: (userId, businessId) =>
      db.asCaller(userId, async (query) => {
        const [row] = await query<{ answer: unknown }>(
          "select identity.business_tax_rate($1) as answer",
          [businessId],
        );
        return taxRateAnswer.parse(row?.answer);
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
        // null keeps a field; the flags tell "clear it" from "keep it". The
        // address goes as text: a string bound to a jsonb param is read as one JSON string.
        const [row] = await query<{ answer: unknown }>(
          "select identity.update_business($1, $2, $3, $4, $5, $6::text::jsonb, $7, $8::text::jsonb, $9, $10, $11, $12, $13, $14) as answer",
          [
            businessId,
            change.name ?? null,
            change.phone ?? null,
            change.phone === null,
            change.timeZone ?? null,
            change.address ? addressParam(change.address) : null,
            change.address === null,
            change.googlePlace
              ? JSON.stringify({
                  place_id: change.googlePlace.placeId,
                  name: change.googlePlace.name,
                  address: change.googlePlace.address,
                })
              : null,
            change.googlePlace === null,
            change.settleUpWeekday ?? null,
            change.worksAlone ?? null,
            change.taxBasisPoints ?? null,
            change.taxBasisPoints === null,
            change.techSharesTax ?? null,
          ],
        );
        return updateAnswer.parse(row?.answer);
      }),
  };
}

export function createBusinessManageCheck(db: Db): BusinessManageCheck {
  return {
    check: (userId, businessId) =>
      db.asCaller(userId, async (query) => {
        await query("select identity.check_business_manage($1)", [businessId]);
      }),
  };
}
