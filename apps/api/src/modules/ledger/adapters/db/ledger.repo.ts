// Postgres side of LedgerRepo: ledger.balances and ledger.entries_page (migrations 20261214060000,
// 20261215014200 for the job type name, 20261229161700 for the job number and pay, 20261215070000 for the tech name, 20261223234000 for jobs and settled_at).
import { type LedgerEntry, ledgerEntryKinds, moneyParties, paymentMethods } from "@jovi/shared";
import { z } from "zod";
import { type Db, utcTime } from "../../../../platform/db";
import type { LedgerRepo, PagedEntry } from "../../application/ports";

const balancesAnswer = z
  .array(
    z.object({
      tech_id: z.uuid(),
      tech_name: z.string().nullable(),
      balance_cents: z.int(),
      jobs: z.int(),
      settled_at: utcTime.nullable(),
    }),
  )
  .transform((rows) =>
    rows.map((r) => ({
      techId: r.tech_id,
      techName: r.tech_name,
      balanceCents: r.balance_cents,
      jobs: r.jobs,
      settledAt: r.settled_at,
    })),
  );

const entryFields = z.object({
  id: z.uuid(),
  tech_id: z.uuid(),
  job_id: z.uuid().nullable(),
  kind: z.enum(ledgerEntryKinds),
  cents: z.int(),
  created_by: z.uuid().nullable(),
  reason: z.string().nullable(),
  created_at: z.string(),
});

const toEntry = (r: z.infer<typeof entryFields>): LedgerEntry => ({
  id: r.id,
  techId: r.tech_id,
  jobId: r.job_id,
  kind: r.kind,
  cents: r.cents,
  createdBy: r.created_by,
  reason: r.reason,
  createdAt: utcTime.parse(r.created_at),
});

/** An entry as a settlement answers it (ledger.entry_answer). */
export const entryRow = entryFields.transform(toEntry);

const pay = z
  .object({
    paid_to: z.enum(moneyParties),
    payment_method: z.enum(paymentMethods).nullable(),
    paid_cents: z.int(),
    tech_share_cents: z.int(),
  })
  .transform((r) => ({
    paidTo: r.paid_to,
    paymentMethod: r.payment_method,
    paidCents: r.paid_cents,
    techShareCents: r.tech_share_cents,
  }));

/** An entry as ledger.entries_page lists it: with its job's type, number and money. */
const listedEntryRow = entryFields
  .extend({
    job_type_name: z.string().nullable(),
    job_number: z.int().nullable(),
    pay: pay.nullable(),
  })
  .transform(
    (r): PagedEntry => ({
      entry: { ...toEntry(r), jobTypeName: r.job_type_name, jobNumber: r.job_number, pay: r.pay },
      at: r.created_at,
    }),
  );

const pageAnswer = z.discriminatedUnion("outcome", [
  z.object({ outcome: z.literal("ok"), entries: z.array(listedEntryRow) }),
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
