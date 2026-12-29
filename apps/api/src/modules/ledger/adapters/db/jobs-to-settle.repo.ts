// Postgres side of JobsToSettleRepo: ledger.jobs_to_settle (migration 20261226160000, tax 20261227170000,
// an invoice's tax 20261229110000, jobs closed as not paid 20270104000000).
import type { SettleGroup } from "@jovi/shared";
import { z } from "zod";
import { type Db, utcTime } from "../../../../platform/db";
import type { JobsToSettleRepo } from "../../application/ports";

const jobRow = z.object({
  job_id: z.uuid(),
  job_number: z.int(),
  job_type_name: z.string(),
  customer_name: z.string().nullable(),
  address: z.string().nullable(),
  closed_at: utcTime,
  tech_id: z.uuid().nullable(),
  tech_name: z.string().nullable(),
  tech_percent: z.int().nullable(),
  // Left out by a database from before B721.
  tax_cents: z.int().nullish(),
  settled_at: utcTime.nullable(),
  both_open: z.boolean(),
  cents: z.int(),
  invoice: z
    .object({
      id: z.uuid(),
      number: z.int(),
      days: z.int(),
      // Left out by a database from before B783.
      tax_cents: z.int().nullish(),
    })
    .transform(({ tax_cents: taxCents, ...invoice }) => ({ ...invoice, taxCents }))
    .nullable(),
  // Left out by a database from before B933.
  not_paid: z
    .object({
      amount_cents: z.int().nullable(),
      tax_basis_points: z.int().nullable(),
      tax_cents: z.int().nullable(),
      total_cents: z.int().nullable(),
    })
    .transform((owed) => ({
      amountCents: owed.amount_cents,
      taxBasisPoints: owed.tax_basis_points,
      taxCents: owed.tax_cents,
      totalCents: owed.total_cents,
    }))
    .nullish(),
});

/** The sign says who owes, as on a balance; an unpaid invoice or job is always the customer's. */
function whoOwes(row: z.infer<typeof jobRow>): SettleGroup["jobs"][number]["owes"] {
  if (row.cents === 0) return null;
  if (row.invoice || row.not_paid) return "customer";
  return row.cents > 0 ? "business" : "tech";
}

const groupRow = z
  .object({
    kind: z.string(),
    tech_id: z.uuid().nullable(),
    tech_name: z.string().nullable(),
    total_cents: z.int(),
    job_count: z.int(),
    settled_at: utcTime.nullable(),
    jobs: z.array(jobRow),
  })
  .transform(
    (g): SettleGroup => ({
      kind: g.kind,
      techId: g.tech_id,
      techName: g.tech_name,
      totalCents: g.total_cents,
      jobCount: g.job_count,
      settledAt: g.settled_at,
      jobs: g.jobs.map((row) => ({
        jobId: row.job_id,
        jobNumber: row.job_number,
        jobTypeName: row.job_type_name,
        customerName: row.customer_name,
        address: row.address,
        closedAt: row.closed_at,
        techId: row.tech_id,
        techName: row.tech_name,
        techPercent: row.tech_percent,
        taxCents: row.tax_cents,
        settledAt: row.settled_at,
        bothOpen: row.both_open,
        cents: row.cents,
        owes: whoOwes(row),
        invoice: row.invoice,
        ...(row.not_paid !== undefined && { notPaid: row.not_paid }),
      })),
    }),
  );

const answerRow = z.discriminatedUnion("outcome", [
  z.object({ outcome: z.literal("not_found") }),
  z
    .object({
      outcome: z.literal("ok"),
      counts: z.object({ all: z.int(), techs: z.int(), customers: z.int() }),
      totals: z.object({
        techs_owe_cents: z.int(),
        you_owe_cents: z.int(),
        customers_owe_cents: z.int().nullable(),
      }),
      groups: z.array(groupRow),
    })
    .transform((a) => ({
      outcome: a.outcome,
      list: {
        counts: a.counts,
        totals: {
          techsOweCents: a.totals.techs_owe_cents,
          youOweCents: a.totals.you_owe_cents,
          customersOweCents: a.totals.customers_owe_cents,
        },
        groups: a.groups,
      },
    })),
]);

export function createJobsToSettleRepo(db: Db): JobsToSettleRepo {
  return {
    list: (userId, businessId, perGroup) =>
      db.asCaller(userId, async (query) => {
        const [row] = await query<{ answer: unknown }>(
          "select ledger.jobs_to_settle($1, $2) as answer",
          [businessId, perGroup],
        );
        return answerRow.parse(row?.answer);
      }),
  };
}
