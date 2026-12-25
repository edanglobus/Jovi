// Postgres side of EstimateRepo: messaging.estimate_email and settle_estimate_email (migration
// 20261224080000, B532), hold_estimate_email (20261226130000, B525) and estimate_page (20261224020000,
// B533). All run with no caller: the outbox listener, the queue, and the page after the link token
// checked out.
import { centsSchema, estimateDecisions } from "@jovi/shared";
import { z } from "zod";
import type { Db } from "../../../../platform/db";
import type {
  EstimateEmailFacts,
  EstimatePageFacts,
  EstimateRepo,
  SettledEstimateEmail,
} from "../../application/ports";
import { logoId, postalAddress } from "./email.repo";

const emailAnswer: z.ZodType<EstimateEmailFacts> = z.discriminatedUnion("outcome", [
  z.object({
    outcome: z.literal("send"),
    to: z.string(),
    inbox: z.string(),
    name: z.string(),
    phone: z.string().nullable(),
    address: postalAddress,
    suppressed: z.boolean(),
    logoId,
    timeZone: z.string(),
    number: z.int(),
    customerName: z.string().nullable(),
    title: z.string(),
    jobAddress: z.string(),
    totalCents: centsSchema,
    validUntil: z.string(),
  }),
  z.object({
    outcome: z.literal("skipped"),
    reason: z.enum(["not_found", "not_open", "no_email", "newer_email"]),
  }),
]);

const settledEmail: z.ZodType<SettledEstimateEmail> = z.discriminatedUnion("outcome", [
  z.object({ outcome: z.literal("failed"), notifications: z.int() }),
  z.object({ outcome: z.enum(["cleared", "unchanged"]) }),
]);

const pageBusiness = z.object({
  name: z.string(),
  phone: z.string().nullable(),
  city: z.string().nullable(),
  region: z.string().nullable(),
});

// Strips any field the page may not show (z.object drops unknown keys).
const pageAnswer: z.ZodType<EstimatePageFacts> = z.discriminatedUnion("outcome", [
  z.object({
    outcome: z.literal("found"),
    business: pageBusiness,
    logoId,
    timeZone: z.string(),
    number: z.int(),
    customerName: z.string().nullable(),
    title: z.string(),
    status: z.enum(["sent", ...estimateDecisions]),
    validUntil: z.string(),
    decidedAt: z.string().nullable(),
    lines: z.array(
      z.object({
        text: z.string(),
        quantity: z.int(),
        unitCents: centsSchema,
        totalCents: centsSchema,
      }),
    ),
    taxBasisPoints: z.int(),
    taxCents: centsSchema,
    totalCents: centsSchema,
    note: z.string().nullable(),
  }),
  z.object({ outcome: z.literal("closed"), business: pageBusiness, logoId }),
  z.object({ outcome: z.literal("not_found") }),
]);

export function createEstimateRepo(db: Db): EstimateRepo {
  const ask = (sql: string, params: (string | boolean | null)[]) =>
    db.asSystem(async (query) => {
      const [row] = await query<{ answer: unknown }>(sql, params);
      return row?.answer;
    });
  return {
    facts: async (businessId, estimateId, emailId) =>
      emailAnswer.parse(
        await ask("select messaging.estimate_email($1, $2, $3) as answer", [
          businessId,
          estimateId,
          emailId,
        ]),
      ),
    holdEmail: async ({ businessId, estimateId, emailId, until }) => {
      await ask("select messaging.hold_estimate_email($1, $2, $3, $4) as answer", [
        businessId,
        estimateId,
        emailId,
        until.toISOString(),
      ]);
    },
    settleEmail: async ({ businessId, estimateId, emailId, failed }) =>
      settledEmail.parse(
        await ask("select messaging.settle_estimate_email($1, $2, $3, $4) as answer", [
          businessId,
          estimateId,
          emailId,
          failed,
        ]),
      ),
    page: async (businessId, estimateId, inbox) =>
      pageAnswer.parse(
        await ask("select messaging.estimate_page($1, $2, $3) as answer", [
          businessId,
          estimateId,
          inbox,
        ]),
      ),
  };
}
