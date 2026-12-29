// Postgres side of JobSearchRepo: jobs.search_jobs (migration 20261214213000, number 20261215062200,
// drill-down filters 20261219090000, shared filter 20261222183000,
// cancel reason 20261223232000, unpaid 20261224090100, closed early 20261225210000,
// quote and notes 20261226180100, tax 20261227170000, is_copy 20261229130000).
import {
  type JobListItem,
  jobNumberSchema,
  jobStatuses,
  type NotPaid,
  paymentMethods,
  type UnpaidInvoice,
} from "@jovi/shared";
import { z } from "zod";
import { type Db, utcTime as utc } from "../../../../platform/db";
import type { JobSearchRepo, JobSearchRows } from "../../application/ports";

/** What jobs.not_paid answers (B933). Left out by a database from before it. */
export const notPaidRow = z
  .object({
    amount_cents: z.int().nullable(),
    tax_basis_points: z.int().nullable(),
    tax_cents: z.int().nullable(),
    total_cents: z.int().nullable(),
  })
  .transform(
    (n): NotPaid => ({
      amountCents: n.amount_cents,
      taxBasisPoints: n.tax_basis_points,
      taxCents: n.tax_cents,
      totalCents: n.total_cents,
    }),
  )
  .nullish();

/** One row of jobs.list_row, the same in every job list. */
export const listRow = z.object({
  id: z.uuid(),
  business_id: z.uuid(),
  number: jobNumberSchema,
  status: z.enum(jobStatuses),
  urgent: z.boolean(),
  job_type: z.object({ name: z.string(), icon: z.string() }),
  customer_id: z.uuid(),
  customer_name: z.string().nullable(),
  address: z.string().nullable(),
  tech_id: z.uuid().nullable(),
  tech_name: z.string().nullable(),
  start: z.string(),
  planned_start: utc.nullish(),
  closed_at: utc.nullable(),
  amount_cents: z.int().nullable(),
  // Left out by a database from before B721.
  tax_cents: z.int().nullish(),
  payment_method: z.enum(paymentMethods).nullable(),
  unpaid_invoice: z
    .object({ id: z.uuid(), number: z.int(), total_cents: z.int() })
    .transform((i): UnpaidInvoice => ({ id: i.id, number: i.number, totalCents: i.total_cents }))
    .nullable(),
  not_paid: notPaidRow,
  // Left out by a database from before B661.
  is_copy: z.boolean().optional(),
  // Left out by a database from before B855.
  imported: z.boolean().optional(),
});

export const listItem = (r: z.infer<typeof listRow>): JobListItem & { isCopy?: true } => ({
  id: r.id,
  businessId: r.business_id,
  number: r.number,
  status: r.status,
  urgent: r.urgent,
  jobType: r.job_type,
  customerId: r.customer_id,
  customerName: r.customer_name,
  address: r.address,
  techId: r.tech_id,
  techName: r.tech_name,
  start: utc.parse(r.start),
  ...(r.planned_start && { plannedStart: r.planned_start }),
  closedAt: r.closed_at,
  amountCents: r.amount_cents,
  taxCents: r.tax_cents,
  paymentMethod: r.payment_method,
  unpaidInvoice: r.unpaid_invoice,
  notPaid: r.not_paid,
  ...(r.is_copy && { isCopy: true as const }),
  ...(r.imported && { imported: true }),
});

const itemRow = listRow
  .extend({ quoted_price_cents: z.int().nullable(), notes: z.string().nullable() })
  .transform((r) => ({
    // The cursor keeps the database's own text, so microseconds survive.
    at: r.start,
    item: { ...listItem(r), quotedPriceCents: r.quoted_price_cents, notes: r.notes },
  }));

const searchAnswer = z
  .object({
    items: z.array(itemRow),
    totals: z.array(
      z.object({
        business_id: z.uuid(),
        jobs: z.int(),
        amount_cents: z.int(),
        tax_cents: z.int().optional(),
        unpaid_cents: z.int(),
      }),
    ),
  })
  .transform(
    (a): JobSearchRows => ({
      items: a.items,
      totals: a.totals.map((t) => ({
        businessId: t.business_id,
        jobs: t.jobs,
        amountCents: t.amount_cents,
        taxCents: t.tax_cents,
        unpaidCents: t.unpaid_cents,
      })),
    }),
  );

export function createJobSearchRepo(db: Db): JobSearchRepo {
  return {
    search: (userId, r) =>
      db.asCaller(userId, async (query) => {
        const [row] = await query<{ answer: unknown }>(
          `select jobs.search_jobs($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14,
                                  $15, $16, $17, $18, $19, $20, $21, $22, $23) as answer`,
          [
            r.businessId,
            r.term,
            r.statuses,
            r.techIds,
            r.jobTypeIds,
            r.customerId,
            r.paymentMethods,
            r.minAmountCents,
            r.maxAmountCents,
            r.from,
            r.to,
            r.after?.at ?? null,
            r.after?.id ?? null,
            r.rows,
            r.leadSources,
            r.weekdays,
            r.hours,
            r.doneFrom,
            r.doneTo,
            r.cancelKinds,
            r.canceledFrom,
            r.canceledTo,
            r.unpaid,
          ],
        );
        return searchAnswer.parse(row?.answer);
      }),
  };
}
