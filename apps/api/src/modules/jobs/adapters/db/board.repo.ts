// Postgres side of BoardRepo: jobs.board (migration 20261214172000, number 20261215062200,
// tech id 20261215084000, customer name 20261215160000, Today 20261222230000,
// unpaid 20261224183000, coming up 20261227220000, tax 20261227231000, left 20270103000000,
// place, price and paid 20270103030000).
import {
  type BoardJob,
  jobNumberSchema,
  jobStatuses,
  paymentMethods,
  type TodayItem,
  type TodayTech,
} from "@jovi/shared";
import { z } from "zod";
import { type Db, utcTime as utc } from "../../../../platform/db";
import type { BoardRead, BoardRepo } from "../../application/ports";
import { notPaidRow } from "./job-search.repo";
import { openMoneyOf, openMoneyRow } from "./open-money";

const boardRow = z
  .object({
    id: z.uuid(),
    number: jobNumberSchema,
    customer_name: z.string().nullable(),
    status: z.enum(jobStatuses),
    urgent: z.boolean(),
    scheduled_at: utc.nullable(),
    job_type: z.object({ name: z.string(), icon: z.string() }),
    tech_id: z.uuid().nullable(),
    tech_name: z.string().nullable(),
    since: utc,
    offered_to: z.int(),
    amount_cents: z.int().nullable(),
    // Left out by a database from before B738.
    tax_cents: z.int().nullish(),
    // Left out by a database from before B923.
    address: z.string().nullish(),
    quoted_price_cents: z.int().nullish(),
    duration_minutes: z.int().optional(),
    payment_method: z.enum(paymentMethods).nullish(),
    not_paid: notPaidRow,
  })
  .transform(
    (r): BoardJob => ({
      id: r.id,
      number: r.number,
      customerName: r.customer_name,
      status: r.status,
      urgent: r.urgent,
      scheduledAt: r.scheduled_at,
      jobType: r.job_type,
      techId: r.tech_id,
      techName: r.tech_name,
      since: r.since,
      offeredTo: r.offered_to,
      amountCents: r.amount_cents,
      taxCents: r.tax_cents,
      address: r.address,
      quotedPriceCents: r.quoted_price_cents,
      minutes: r.duration_minutes,
      paymentMethod: r.payment_method,
      notPaid: r.not_paid,
    }),
  );

const name = z.string().nullable();

const needsYouRow = z
  .discriminatedUnion("reason", [
    z.object({
      reason: z.literal("late"),
      job: boardRow,
      late_since: utc,
      tech_phone: z.string().nullable(),
    }),
    z.object({ reason: z.literal("no_tech"), job: boardRow }),
    z.object({
      reason: z.literal("not_closed"),
      job: boardRow,
      jobs: z.int(),
      since_day: z.iso.date(),
      tech_name: name,
    }),
    z.object({ reason: z.literal("question"), job: boardRow, tech_name: name, asked_at: utc }),
    z.object({
      reason: z.literal("balance"),
      tech_id: z.uuid(),
      tech_name: name,
      balance_cents: z.int(),
      jobs: z.int(),
      settled_at: utc.nullable(),
    }),
  ])
  .transform((r): TodayItem => {
    switch (r.reason) {
      case "late":
        return { reason: r.reason, job: r.job, lateSince: r.late_since, techPhone: r.tech_phone };
      case "no_tech":
        return r;
      case "not_closed":
        return {
          reason: r.reason,
          job: r.job,
          jobs: r.jobs,
          sinceDay: r.since_day,
          techName: r.tech_name,
        };
      case "question":
        return { reason: r.reason, job: r.job, techName: r.tech_name, askedAt: r.asked_at };
      case "balance":
        return {
          reason: r.reason,
          techId: r.tech_id,
          techName: r.tech_name,
          balanceCents: r.balance_cents,
          jobs: r.jobs,
          settledAt: r.settled_at,
        };
    }
  });

const techRow = z
  .object({
    id: z.uuid(),
    name,
    phone: z.string().nullable(),
    available: z.boolean(),
    now: z.object({ job: boardRow, start: utc }).nullable(),
    free_until: utc.nullable(),
    off_until: z.string().nullish(),
  })
  .transform(
    ({ free_until, off_until, ...tech }): TodayTech => ({
      ...tech,
      freeUntil: free_until,
      ...(off_until && { offUntil: off_until }),
    }),
  );

const boardAnswer = z
  .object({
    time_zone: z.string(),
    day: z.iso.date(),
    open_now: z.array(boardRow),
    today: z.array(boardRow),
    closed: z.array(boardRow),
    revenue_cents: z.int(),
    needs_you: z.array(needsYouRow),
    needs_you_count: z.int(),
    unpaid: z.object({ invoices: z.int(), total_cents: z.int() }).nullable(),
    coming_up: z.object({ jobs: z.array(boardRow), count: z.int() }),
    techs: z.array(techRow),
    totals: z.object({
      jobs: z.int(),
      done: z.int(),
      in_progress: z.int(),
      booked_cents: z.int(),
      techs_owe_cents: z.int().nullable(),
    }),
    settle_up_on: z.iso.date(),
    // Left out by a database from before B1004.
    booked_ahead: z
      .object({ with_tax_cents: z.int(), before_tax_cents: z.int(), no_price: z.int() })
      .transform((ahead) => ({
        withTaxCents: ahead.with_tax_cents,
        beforeTaxCents: ahead.before_tax_cents,
        noPrice: ahead.no_price,
      }))
      .optional(),
    // Left out by a database from before B897.
    left_today: z
      .object({
        done_cents: z.int(),
        open: z.array(openMoneyRow.extend({ price_cents: z.int() }).transform(openMoneyOf)),
      })
      .nullable()
      .default(null),
    // Left out by a database from before B923; null for someone who can't see invoices.
    owed_jobs: z.array(z.uuid()).nullish(),
  })
  .transform(
    (b): BoardRead => ({
      timeZone: b.time_zone,
      day: b.day,
      openNow: b.open_now,
      today: b.today,
      closed: b.owed_jobs
        ? b.closed.map((job) => ({ ...job, isUnpaid: b.owed_jobs?.includes(job.id) ?? false }))
        : b.closed,
      revenueCents: b.revenue_cents,
      seesPaid: Array.isArray(b.owed_jobs),
      needsYou: b.needs_you,
      needsYouCount: b.needs_you_count,
      unpaid: b.unpaid && { invoices: b.unpaid.invoices, totalCents: b.unpaid.total_cents },
      comingUp: b.coming_up,
      techs: b.techs,
      totals: {
        jobs: b.totals.jobs,
        done: b.totals.done,
        inProgress: b.totals.in_progress,
        bookedCents: b.totals.booked_cents,
        techsOweCents: b.totals.techs_owe_cents,
        ...(b.booked_ahead && { booked: b.booked_ahead }),
      },
      settleUpOn: b.settle_up_on,
      leftToday: b.left_today && { doneCents: b.left_today.done_cents, open: b.left_today.open },
    }),
  );

export function createBoardRepo(db: Db): BoardRepo {
  return {
    read: (userId, businessId) =>
      db.asCaller(userId, async (query) => {
        const [row] = await query<{ answer: unknown }>("select jobs.board($1) as answer", [
          businessId,
        ]);
        return boardAnswer.parse(row?.answer);
      }),
  };
}
