// Postgres side of ReceiptRepo: messaging.receipt_email and receipt_page (migration
// 20261219095000, B126), mark_receipt_sent (B319), hold_receipt and mark_receipt_failed (B692). All run with
// no caller: the outbox listener, and the page after the link token checked out.
import { centsSchema, paymentMethods } from "@jovi/shared";
import { z } from "zod";
import type { Db } from "../../../../platform/db";
import type { ReceiptFacts, ReceiptPageFacts, ReceiptRepo } from "../../application/ports";
import { logoId, postalAddress } from "./email.repo";

// Strips anything that is not the customer's (z.object drops unknown keys).
const receiptLines = z
  .object({
    jobCents: centsSchema,
    serviceFeeCents: centsSchema,
    parts: z.array(z.object({ name: z.string(), quantity: z.int(), amountCents: centsSchema })),
  })
  .nullable()
  .default(null);

const receiptAnswer: z.ZodType<ReceiptFacts> = z.discriminatedUnion("outcome", [
  z.object({
    outcome: z.literal("send"),
    to: z.string(),
    inbox: z.string(),
    customerName: z.string().nullable(),
    name: z.string(),
    phone: z.string().nullable(),
    address: postalAddress,
    suppressed: z.boolean(),
    number: z.number().int(),
    title: z.string(),
    amountCents: centsSchema,
    taxCents: centsSchema,
    lines: receiptLines,
    paymentMethod: z.enum(paymentMethods).nullable(),
    closedAt: z.string(),
    timeZone: z.string(),
    logoId,
  }),
  z.object({
    outcome: z.literal("skipped"),
    reason: z.enum(["not_found", "no_email", "invoiced"]),
  }),
]);

const pageBusiness = z.object({ name: z.string(), phone: z.string().nullable() });

// Strips any field the page may not show (z.object drops unknown keys).
const receiptPageAnswer: z.ZodType<ReceiptPageFacts> = z.discriminatedUnion("outcome", [
  z.object({
    outcome: z.literal("found"),
    business: pageBusiness,
    number: z.number().int(),
    closedAt: z.string(),
    timeZone: z.string(),
    customerName: z.string().nullable(),
    address: z.string().nullable(),
    title: z.string(),
    amountCents: centsSchema,
    taxBasisPoints: z.int(),
    taxCents: centsSchema,
    lines: receiptLines,
    paymentMethod: z.enum(paymentMethods),
    logoId,
  }),
  z.object({ outcome: z.literal("expired"), business: pageBusiness, logoId }),
  z.object({ outcome: z.literal("not_found") }),
]);

export function createReceiptRepo(db: Db): ReceiptRepo {
  return {
    facts: (businessId, jobId, eventId) =>
      db.asSystem(async (query) => {
        const [row] = await query<{ answer: unknown }>(
          "select messaging.receipt_email($1, $2, $3) as answer",
          [businessId, jobId, eventId],
        );
        return receiptAnswer.parse(row?.answer);
      }),
    page: (businessId, jobId, inbox) =>
      db.asSystem(async (query) => {
        const [row] = await query<{ answer: unknown }>(
          "select messaging.receipt_page($1, $2, $3) as answer",
          [businessId, jobId, inbox],
        );
        return receiptPageAnswer.parse(row?.answer);
      }),
    markSent: (businessId, jobId) =>
      db.asSystem(async (query) => {
        await query("select messaging.mark_receipt_sent($1, $2)", [businessId, jobId]);
      }),
    hold: (businessId, jobId, until) =>
      db.asSystem(async (query) => {
        await query("select messaging.hold_receipt($1, $2, $3)", [businessId, jobId, until]);
      }),
    markFailed: (businessId, jobId) =>
      db.asSystem(async (query) => {
        await query("select messaging.mark_receipt_failed($1, $2)", [businessId, jobId]);
      }),
  };
}
