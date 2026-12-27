// Postgres side of HistoryMonthsRepo and SettlementExportRepo: analytics.history_months and
// analytics.settlement_export (migrations 20261215090000, 20261215163000), and the export's audit
// door audit.record_settlement_export (20261219092000). Since B177
// (20261215230000) each month's numbers come from the analytics.monthly_stats summary.
import {
  type HistoryMonth,
  ledgerEntryKinds,
  monthScopes,
  monthSettlementStates,
  nextSettleUpOn,
  type Settlement,
} from "@jovi/shared";
import { z } from "zod";
import { type Db, utcTime } from "../../../../platform/db";
import type { HistoryMonthsRepo, SettlementExportRepo } from "../../application/ports";

const monthRow = z
  .object({
    month: z.string(),
    revenue_cents: z.int(),
    jobs_done: z.int(),
    average_cents: z.int().nullable(),
    business_profit_cents: z.int().nullable(),
    earnings_cents: z.int().nullable(),
    // Left out by a database from before B855.
    imported_jobs: z.int().nullish(),
    settlement: z.enum(monthSettlementStates),
  })
  .transform(
    (m): HistoryMonth => ({
      month: m.month,
      revenueCents: m.revenue_cents,
      jobsDone: m.jobs_done,
      averageCents: m.average_cents,
      businessProfitCents: m.business_profit_cents,
      earningsCents: m.earnings_cents,
      importedJobs: m.imported_jobs ?? null,
      settlement: m.settlement,
    }),
  );

// B195: the settle-up day; the API decides its next date from the clock in the business zone.
const monthsAnswer = z
  .object({
    time_zone: z.string(),
    scope: z.enum(monthScopes),
    months: z.array(monthRow),
    settle_up_weekday: z.int(),
  })
  .transform((a) => ({
    timeZone: a.time_zone,
    scope: a.scope,
    months: a.months,
    settleUp: {
      weekday: a.settle_up_weekday,
      nextOn: nextSettleUpOn(a.settle_up_weekday, new Date(), a.time_zone),
    },
  }));

export function createHistoryMonthsRepo(db: Db): HistoryMonthsRepo {
  return {
    read: (userId, businessId) =>
      db.asCaller(userId, async (query) => {
        const [row] = await query<{ answer: unknown }>(
          "select analytics.history_months($1) as answer",
          [businessId],
        );
        return monthsAnswer.parse(row?.answer);
      }),
  };
}

// The row ledger.settlement_view answers, read as getSettlement reads it.
const settlementRow = z
  .object({
    id: z.uuid(),
    business_id: z.uuid(),
    tech_id: z.uuid(),
    amount_cents: z.int(),
    entry_count: z.int(),
    closed_at: utcTime,
    closed_by: z.uuid().nullable(),
  })
  .transform(
    (s): Settlement => ({
      id: s.id,
      businessId: s.business_id,
      techId: s.tech_id,
      amountCents: s.amount_cents,
      entryCount: s.entry_count,
      closedAt: s.closed_at,
      closedBy: s.closed_by,
    }),
  );

const exportAnswer = z.discriminatedUnion("outcome", [
  z.object({ outcome: z.literal("not_found") }),
  z.object({
    outcome: z.literal("ok"),
    time_zone: z.string(),
    tech_name: z.string().nullable(),
    settlement: settlementRow,
    moves: z.array(
      z.object({
        kind: z.enum(ledgerEntryKinds),
        cents: z.int(),
        created_at: utcTime,
        job_type: z.string().nullable(),
      }),
    ),
    jobs: z.array(
      z.object({
        closed_at: utcTime.nullable(),
        job_type: z.string(),
        customer_name: z.string().nullable(),
        amount_cents: z.int().nullable(),
        // Left out by a database from before B721.
        tax_cents: z.int().nullish(),
        move_cents: z.int(),
      }),
    ),
  }),
]);

export function createSettlementExportRepo(db: Db): SettlementExportRepo {
  return {
    read: (userId, businessId, settlementId) =>
      db.asCaller(userId, async (query) => {
        const [row] = await query<{ answer: unknown }>(
          "select analytics.settlement_export($1, $2) as answer",
          [businessId, settlementId],
        );
        const answer = exportAnswer.parse(row?.answer);
        if (answer.outcome === "not_found") return null;
        return {
          timeZone: answer.time_zone,
          techName: answer.tech_name,
          settlement: answer.settlement,
          moves: answer.moves.map((m) => ({
            kind: m.kind,
            cents: m.cents,
            createdAt: m.created_at,
            jobType: m.job_type,
          })),
          jobs: answer.jobs.map((j) => ({
            closedAt: j.closed_at,
            jobType: j.job_type,
            customerName: j.customer_name,
            amountCents: j.amount_cents,
            taxCents: j.tax_cents,
            moveCents: j.move_cents,
          })),
        };
      }),
    recordExport: (userId, businessId, settlementId, jobs) =>
      db.asCaller(userId, async (query) => {
        await query("select audit.record_settlement_export($1, $2, $3)", [
          businessId,
          settlementId,
          jobs,
        ]);
      }),
  };
}
