// Postgres side of LedgerRepo: ledger.balances and ledger.entries_page (migration 20261214060000).
import { ledgerEntryKinds } from "@jovi/shared";
import { z } from "zod";
import { type Db, utcTime } from "../../../../platform/db";
import type { LedgerRepo, PagedEntry } from "../../application/ports";

const balancesAnswer = z
  .array(z.object({ tech_id: z.uuid(), balance_cents: z.int() }))
  .transform((rows) => rows.map((r) => ({ techId: r.tech_id, balanceCents: r.balance_cents })));

export const entryRow = z
  .object({
    id: z.uuid(),
    tech_id: z.uuid(),
    job_id: z.uuid().nullable(),
    kind: z.enum(ledgerEntryKinds),
    cents: z.int(),
    created_by: z.uuid().nullable(),
    created_at: z.string(),
  })
  .transform(
    (r): PagedEntry => ({
      entry: {
        id: r.id,
        techId: r.tech_id,
        jobId: r.job_id,
        kind: r.kind,
        cents: r.cents,
        createdBy: r.created_by,
        createdAt: utcTime.parse(r.created_at),
      },
      at: r.created_at,
    }),
  );

const pageAnswer = z.discriminatedUnion("outcome", [
  z.object({ outcome: z.literal("ok"), entries: z.array(entryRow) }),
  z.object({ outcome: z.literal("not_found") }),
]);

export function createLedgerRepo(db: Db): LedgerRepo {
  return {
    balances: (userId, businessId) =>
      db.asCaller(userId, async (query) => {
        const [row] = await query<{ answer: unknown }>("select ledger.balances($1) as answer", [
          businessId,
        ]);
        return balancesAnswer.parse(row?.answer);
      }),
    entriesPage: (userId, request) =>
      db.asCaller(userId, async (query) => {
        const [row] = await query<{ answer: unknown }>(
          "select ledger.entries_page($1, $2, $3, $4, $5) as answer",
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
  };
}
