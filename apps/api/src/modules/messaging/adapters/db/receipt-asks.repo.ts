// Postgres side of ReceiptAsksRepo: messaging.ask_receipt and messaging.receipt_state (migration
// 20261227080000, B717), as the caller.
import { err, ok, type Receipt } from "@jovi/shared";
import { z } from "zod";
import { type Db, type Query, utcTime } from "../../../../platform/db";
import { documentEmailLimits } from "../../../../platform/document-email-limits";
import { rateLimited } from "../../../../platform/errors";
import { onceAsCaller, Refused } from "../../../../platform/idempotency";
import { type RateLimits, retryAfterSeconds } from "../../../../platform/rate-limit";
import {
  type ReceiptAsksRepo,
  type ReceiptRefusal,
  receiptRefusals,
} from "../../application/ports";

/** messaging.receipt_facts; also inside jobs.job_detail. */
export const receiptRow = z
  .object({
    to: z.string().nullable(),
    invoiced: z.boolean(),
    asked_at: utcTime.nullable(),
    sent_at: utcTime.nullable(),
  })
  .transform(
    (r): Receipt => ({
      to: r.to,
      invoiced: r.invoiced,
      askedAt: r.asked_at,
      sentAt: r.sent_at,
    }),
  );

const askAnswer = z.discriminatedUnion("outcome", [
  z.object({ outcome: z.literal("asked"), inbox: z.string() }),
  z.object({ outcome: z.literal("going") }),
  z.object({ outcome: z.enum(receiptRefusals) }),
]);

async function readState(query: Query, businessId: string, jobId: string) {
  const [row] = await query<{ receipt: unknown }>(
    "select messaging.receipt_state($1, $2) as receipt",
    [businessId, jobId],
  );
  return receiptRow.nullable().parse(row?.receipt ?? null);
}

export function createReceiptAsksRepo(db: Db, rateLimits: RateLimits): ReceiptAsksRepo {
  return {
    ask: async (userId, { businessId, jobId, customerEmail }, once) => {
      const readAgain = async (query: Query) => {
        const receipt = await readState(query, businessId, jobId);
        if (!receipt) throw new Refused<ReceiptRefusal>("not_found");
        return receipt;
      };
      const asked = await onceAsCaller<Receipt, ReceiptRefusal>(
        db,
        userId,
        { businessId, ...once },
        {
          work: async (query) => {
            const [row] = await query<{ answer: unknown }>(
              "select messaging.ask_receipt($1, $2, $3) as answer",
              [businessId, jobId, customerEmail ?? null],
            );
            const answer = askAnswer.parse(row?.answer);
            if (answer.outcome === "asked") {
              // Throws when full, so the ask is undone.
              const full = await rateLimits.take(
                documentEmailLimits("receipt", { userId, businessId, jobId, inbox: answer.inbox }),
                query,
              );
              if (full) throw rateLimited(full.name, retryAfterSeconds(full.waitMs));
            } else if (answer.outcome !== "going") {
              throw new Refused(answer.outcome);
            }
            return readAgain(query);
          },
          readAgain,
        },
      );
      return asked.ok ? ok(asked.value.value) : err(asked.error);
    },
    state: (userId, businessId, jobId) =>
      db.asCaller(userId, (query) => readState(query, businessId, jobId)),
  };
}
