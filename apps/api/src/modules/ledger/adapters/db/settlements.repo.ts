// Postgres side of SettlementsRepo: ledger.close_settlement, settlements_page and
// settlement_view (migrations 20261214070000 and 20261227040000).
import { type Settlement, settlementSchema } from "@jovi/shared";
import { z } from "zod";
import { type Db, utcTime } from "../../../../platform/db";
import { onceOnly } from "../../../../platform/idempotency";
import type { SettlementsRepo } from "../../application/ports";
import { entryRow } from "./ledger.repo";

const settlementRow = z
  .object({
    id: z.uuid(),
    business_id: z.uuid(),
    tech_id: z.uuid(),
    amount_cents: z.int(),
    entry_count: z.int(),
    closed_at: z.string(),
    closed_by: z.uuid().nullable(),
  })
  .transform((s) => ({
    settlement: {
      id: s.id,
      businessId: s.business_id,
      techId: s.tech_id,
      amountCents: s.amount_cents,
      entryCount: s.entry_count,
      closedAt: utcTime.parse(s.closed_at),
      closedBy: s.closed_by,
    } satisfies Settlement,
    at: s.closed_at,
  }));

const closeAnswer = z.discriminatedUnion("outcome", [
  z.object({ outcome: z.literal("closed"), settlement: settlementRow }),
  z.object({ outcome: z.enum(["nothing_to_settle", "balance_changed"]) }),
]);

const pageAnswer = z.discriminatedUnion("outcome", [
  z.object({ outcome: z.literal("ok"), settlements: z.array(settlementRow) }),
  z.object({ outcome: z.literal("not_found") }),
]);

const viewAnswer = z.discriminatedUnion("outcome", [
  z.object({ outcome: z.literal("ok"), settlement: settlementRow, entries: z.array(entryRow) }),
  z.object({ outcome: z.literal("not_found") }),
]);

/** A stored answer is already in the API's shape (keys live 24 hours). */
const storedAnswer = z.object({ settlement: settlementSchema });

/** Thrown inside the transaction to roll it back, the key claim too. */
class NotSettled extends Error {
  constructor(readonly outcome: "nothing_to_settle" | "balance_changed") {
    super(outcome);
  }
}

export function createSettlementsRepo(db: Db): SettlementsRepo {
  return {
    close: async (userId, request) => {
      try {
        const once = await db.asCaller(userId, (query) =>
          onceOnly(
            query,
            { businessId: request.businessId, key: request.key, requestHash: request.requestHash },
            async () => {
              const [row] = await query<{ answer: unknown }>(
                "select ledger.close_settlement($1, $2, $3) as answer",
                [request.businessId, request.techId, request.seenBalanceCents ?? null],
              );
              const closed = closeAnswer.parse(row?.answer);
              if (closed.outcome !== "closed") throw new NotSettled(closed.outcome);
              return { settlement: closed.settlement.settlement };
            },
          ),
        );
        switch (once.outcome) {
          case "first":
            return { outcome: "closed", settlement: once.value.settlement };
          case "repeat":
            return { outcome: "repeat", settlement: storedAnswer.parse(once.answer).settlement };
          case "reused":
            return { outcome: "reused" };
        }
      } catch (error) {
        if (error instanceof NotSettled) return { outcome: error.outcome };
        throw error;
      }
    },
    page: (userId, request) =>
      db.asCaller(userId, async (query) => {
        const [row] = await query<{ answer: unknown }>(
          "select ledger.settlements_page($1, $2, $3, $4, $5) as answer",
          [
            request.businessId,
            request.techId,
            request.before?.at ?? null,
            request.before?.id ?? null,
            request.rows,
          ],
        );
        return pageAnswer.parse(row?.answer);
      }),
    view: (userId, businessId, settlementId) =>
      db.asCaller(userId, async (query) => {
        const [row] = await query<{ answer: unknown }>(
          "select ledger.settlement_view($1, $2) as answer",
          [businessId, settlementId],
        );
        const viewed = viewAnswer.parse(row?.answer);
        if (viewed.outcome !== "ok") return null;
        return {
          settlement: viewed.settlement.settlement,
          entries: viewed.entries,
        };
      }),
  };
}
