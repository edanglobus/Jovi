// Postgres side of JobsTableRepo: jobs.jobs_table (migration 20261222183000, cancel reason 20261223232000,
// unpaid 20261224090100, waiting estimates 20261225183000, tax 20261227170000,
// number 20261228170000).
import { tableReasons } from "@jovi/shared";
import { z } from "zod";
import { type Db, utcTime as utc } from "../../../../platform/db";
import type { JobsTableRepo, JobsTableRows } from "../../application/ports";
import { listItem, listRow } from "./job-search.repo";

const tableRow = listRow
  .extend({
    day: z.iso.date(),
    needs_you: z.enum(tableReasons).nullable(),
    place: z.int(),
    days_ago: z.int(),
    late_since: utc.nullable(),
    quoted_price_cents: z.int().nullable(),
    waiting_estimate_cents: z.int().nullable(),
    tech_phone: z.string().nullable(),
  })
  .transform((r): JobsTableRows["items"][number] => ({
    at: { place: r.place, daysAgo: r.days_ago, start: r.start, id: r.id },
    item: {
      ...listItem(r),
      day: r.day,
      quotedPriceCents: r.quoted_price_cents,
      ...(r.waiting_estimate_cents !== null && { waitingEstimateCents: r.waiting_estimate_cents }),
      needsYou: r.needs_you,
      lateSince: r.late_since,
      techPhone: r.tech_phone,
    },
  }));

const tableAnswer = z
  .object({
    moment: z.string(),
    time_zone: z.string(),
    today: z.iso.date(),
    items: z.array(tableRow),
    groups: z.array(
      z.object({ day: z.iso.date().nullable(), jobs: z.int(), total_cents: z.int() }),
    ),
    totals: z.object({
      jobs: z.int(),
      paid_cents: z.int(),
      unpaid_cents: z.int(),
      still_to_do_cents: z.int(),
    }),
    needs_you_jobs: z.int(),
    all_jobs: z.int(),
  })
  .transform(
    (a): JobsTableRows => ({
      moment: a.moment,
      timeZone: a.time_zone,
      today: a.today,
      items: a.items,
      groups: a.groups.map((g) => ({ day: g.day, jobs: g.jobs, totalCents: g.total_cents })),
      totals: {
        jobs: a.totals.jobs,
        totalCents: a.totals.paid_cents + a.totals.unpaid_cents + a.totals.still_to_do_cents,
        paidCents: a.totals.paid_cents,
        unpaidCents: a.totals.unpaid_cents,
        stillToDoCents: a.totals.still_to_do_cents,
      },
      needsYouJobs: a.needs_you_jobs,
      allJobs: a.all_jobs,
    }),
  );

export function createJobsTableRepo(db: Db): JobsTableRepo {
  return {
    read: (userId, r) =>
      db.asCaller(userId, async (query) => {
        const [row] = await query<{ answer: unknown }>(
          `select jobs.jobs_table($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14,
                                  $15, $16, $17, $18, $19, $20, $21, $22, $23,
                                  $24, $25, $26, $27, $28, $29, $30) as answer`,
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
            r.leadSources,
            r.weekdays,
            r.hours,
            r.doneFrom,
            r.doneTo,
            r.needsYou,
            r.after?.moment ?? null,
            r.after?.place ?? null,
            r.after?.daysAgo ?? null,
            r.after?.start ?? null,
            r.after?.id ?? null,
            r.rows,
            r.cancelKinds,
            r.canceledFrom,
            r.canceledTo,
            r.unpaid,
            r.withUnpaid,
            r.waitingOfLast,
            r.number,
          ],
        );
        return tableAnswer.parse(row?.answer);
      }),
  };
}
