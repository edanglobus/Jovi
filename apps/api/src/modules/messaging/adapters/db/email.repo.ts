// Postgres side of EmailRepo: messaging.email_context, unsubscribe_target and unsubscribe_email
// (migration 20261215213000, B125), on_the_way_email (20261219091000, B128),
// settle_on_the_way (20261226190000, B686).
import { z } from "zod";
import type { Db } from "../../../../platform/db";
import type {
  EmailContext,
  EmailRepo,
  OnTheWayFacts,
  UnsubscribeOutcome,
} from "../../application/ports";

export const postalAddress = z
  .object({
    street: z.string(),
    unit: z.string().nullish(),
    city: z.string(),
    region: z.string(),
    postal_code: z.string(),
    country: z.string(),
  })
  .nullable();

/** The business's logo id (B148, files.current_logo); null when it has none or the key is absent. */
export const logoId = z
  .uuid()
  .nullish()
  .transform((id) => id ?? null);

const contextAnswer: z.ZodType<EmailContext> = z.discriminatedUnion("outcome", [
  z.object({
    outcome: z.literal("found"),
    name: z.string(),
    address: postalAddress,
    suppressed: z.boolean(),
    logoId,
  }),
  z.object({ outcome: z.literal("not_found") }),
]);

const unsubscribeAnswer: z.ZodType<UnsubscribeOutcome> = z.discriminatedUnion("outcome", [
  z.object({ outcome: z.enum(["found", "unsubscribed"]), name: z.string() }),
  z.object({ outcome: z.literal("not_found") }),
]);

const onTheWayAnswer: z.ZodType<OnTheWayFacts> = z.discriminatedUnion("outcome", [
  z.object({
    outcome: z.literal("send"),
    to: z.string(),
    techName: z.string().nullable(),
    customerName: z.string().nullable(),
    title: z.string(),
    jobAddress: z.string().nullable(),
    scheduledAt: z.string().nullable(),
    timeZone: z.string(),
    name: z.string(),
    phone: z.string().nullable(),
    address: postalAddress,
    suppressed: z.boolean(),
    logoId,
  }),
  z.object({
    outcome: z.literal("skipped"),
    reason: z.enum(["not_found", "not_on_the_way", "no_email"]),
  }),
]);

export function createEmailRepo(db: Db): EmailRepo {
  return {
    context: (userId, businessId, email) =>
      db.asCaller(userId, async (query) => {
        const [row] = await query<{ answer: unknown }>(
          "select messaging.email_context($1, $2) as answer",
          [businessId, email],
        );
        return contextAnswer.parse(row?.answer);
      }),
    onTheWayFacts: (businessId, jobId, eventId) =>
      db.asSystem(async (query) => {
        const [row] = await query<{ answer: unknown }>(
          "select messaging.on_the_way_email($1, $2, $3) as answer",
          [businessId, jobId, eventId],
        );
        return onTheWayAnswer.parse(row?.answer);
      }),
    settleOnTheWay: ({ businessId, jobId, eventId, told }) =>
      db.asSystem(async (query) => {
        await query("select messaging.settle_on_the_way($1, $2, $3, $4)", [
          businessId,
          jobId,
          eventId,
          told,
        ]);
      }),
    unsubscribeTarget: (businessId) =>
      db.asSystem(async (query) => {
        const [row] = await query<{ answer: unknown }>(
          "select messaging.unsubscribe_target($1) as answer",
          [businessId],
        );
        return unsubscribeAnswer.parse(row?.answer);
      }),
    unsubscribe: (businessId, email) =>
      db.asSystem(async (query) => {
        const [row] = await query<{ answer: unknown }>(
          "select messaging.unsubscribe_email($1, $2) as answer",
          [businessId, email],
        );
        return unsubscribeAnswer.parse(row?.answer);
      }),
  };
}
