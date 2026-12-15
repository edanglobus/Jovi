// Postgres side of EmailRepo: messaging.email_context, unsubscribe_target and unsubscribe_email
// (migration 20261215201500, B125).
import { z } from "zod";
import type { Db } from "../../../../platform/db";
import type { EmailContext, EmailRepo, UnsubscribeOutcome } from "../../application/ports";

const contextAnswer: z.ZodType<EmailContext> = z.discriminatedUnion("outcome", [
  z.object({
    outcome: z.literal("found"),
    name: z.string(),
    address: z
      .object({
        street: z.string(),
        unit: z.string().nullish(),
        city: z.string(),
        region: z.string(),
        postal_code: z.string(),
        country: z.string(),
      })
      .nullable(),
    suppressed: z.boolean(),
  }),
  z.object({ outcome: z.literal("not_found") }),
]);

const unsubscribeAnswer: z.ZodType<UnsubscribeOutcome> = z.discriminatedUnion("outcome", [
  z.object({ outcome: z.enum(["found", "unsubscribed"]), name: z.string() }),
  z.object({ outcome: z.literal("not_found") }),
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
