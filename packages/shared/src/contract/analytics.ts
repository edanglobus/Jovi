// Analytics routes and shapes: one month in numbers (F9).
// Spec: agent-os/specs/2026-12-14-2035-monthly-insights
import { z } from "zod";
import { MAX_MONTHLY_GOAL_CENTS } from "../constants/limits";
import { checkJobFilters, jobFiltersSchema } from "./jobs";
import { settlementSchema } from "./ledger";
import { defineRoute } from "./route";

/** business: every job (caller holds analytics.view_all). own: only the caller's jobs. */
export const monthScopes = ["business", "own"] as const;

/** A month as `yyyy-mm`, read in the business time zone. Year 0000 is no date, so it is refused. */
export const monthSchema = z.string().regex(/^(?!0000)\d{4}-(0[1-9]|1[0-2])$/, "yyyy-mm");

export const monthNumbersSchema = z.object({
  /** Sum of amounts of jobs done (closed, not canceled) in the month. */
  revenueCents: z.int(),
  /** Jobs done in the month. */
  jobsDone: z.int(),
  /** Jobs canceled in the month. */
  jobsCanceled: z.int(),
  /** revenueCents / jobsDone, rounded half up; null with no job done. */
  averageCents: z.int().nullable(),
  /** Canceled / (done + canceled) in basis points (420 = 4.2%), half up; null with none closed. */
  cancelRateBasisPoints: z.int().nullable(),
  /** Business share minus parts the business paid. Only in scope business, else null. */
  businessProfitCents: z.int().nullable(),
  /** The caller's tech share minus parts they paid. Only in scope own, else null. */
  earningsCents: z.int().nullable(),
});
export type MonthNumbers = z.infer<typeof monthNumbersSchema>;

/** A tech's own month (B144): only their done jobs of the asked month. */
export const myMonthSchema = z.object({
  /** earningsCents / jobsDone of this month, cents, half up; null with no job done. */
  averageEarningsCents: z.int().nullable(),
  /** Earnings per weekday of closed_at in the business time zone, Monday first, 7 items. */
  bestDays: z.array(z.int()).length(7),
  /** Earnings per job type of done jobs, most first, then name; no row for 0 jobs. */
  byJobType: z.array(z.object({ jobTypeId: z.uuid(), name: z.string(), earningsCents: z.int() })),
  /** The caller's goal in this business (B159), cents; null with none. Same on every month. */
  goalCents: z.int().nullable(),
});
export type MyMonth = z.infer<typeof myMonthSchema>;

export const getMonthInsights = defineRoute({
  id: "getMonthInsights",
  method: "get",
  path: "/v1/insights/month",
  tag: "analytics",
  summary:
    "One month in numbers for one business, with the month before: every job if you see all analytics, else only your own",
  access: "signed_in",
  query: z.object({ businessId: z.uuid(), month: monthSchema.optional() }),
  response: {
    status: 200,
    schema: z.object({
      /** IANA zone of the business; months follow it, never the phone's or the server's. */
      timeZone: z.string(),
      /** The month asked, or the business's current month. */
      month: monthSchema,
      scope: z.enum(monthScopes),
      current: monthNumbersSchema,
      /** The month before, for "vs last month". */
      previous: monthNumbersSchema,
      /** Only in scope own, for `month` (not the month before); null in scope business. */
      myMonth: myMonthSchema.nullable(),
    }),
  },
  errors: [
    { status: 400, code: "validation_failed", when: "businessId or month is wrong" },
    { status: 404, code: "not_found", when: "The caller is not in the business" },
  ],
});

export type MonthInsights = z.infer<typeof getMonthInsights.response.schema>;

// Excel export of the filtered job list (F12, B27).
// Spec: agent-os/specs/2026-12-15-0200-history-export

/** Most jobs one export holds; more must be narrowed with filters (one request, no background job yet). */
export const EXPORT_MAX_JOBS = 10_000;

/** MIME type of the Excel file the export answers. */
export const XLSX_MIME_TYPE = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

// POST, not GET: the filters can hold a phone or a name, which must stay out of URLs and logs.
export const exportJobs = defineRoute({
  id: "exportJobs",
  method: "post",
  path: "/v1/exports/jobs",
  tag: "analytics",
  summary:
    "An Excel file of exactly the jobs the same filters list in searchJobs, with their totals: every job if you see all jobs in a business, else your own",
  access: "signed_in",
  noBusinessCheck:
    "Reads through searchJobs: a businessId filter is checked, and the database scopes each business by the caller's live actions",
  body: checkJobFilters(jobFiltersSchema),
  response: {
    status: 200,
    schema: z.object({
      /** The .xlsx file, base64. Sheets: Jobs, Summary (per business and per tech). */
      fileBase64: z.base64(),
      mimeType: z.literal(XLSX_MIME_TYPE),
      /** Jobs in the file, the same number searchJobs counts for these filters. */
      jobs: z.int().min(0),
      /** Same lines as searchJobs totals: one per business, money never added across businesses. */
      totals: z.array(
        z.object({ businessId: z.uuid(), jobs: z.int().min(0), amountCents: z.int() }),
      ),
    }),
  },
  errors: [
    {
      status: 400,
      code: "validation_failed",
      when: "A filter is wrong, minAmountCents is above maxAmountCents, or from is not before to",
    },
    {
      status: 403,
      code: "permission_denied",
      when: "The caller was turned off in the businessId business after the token was issued",
    },
    { status: 404, code: "not_found", when: "The caller is not in the businessId business" },
    {
      status: 422,
      code: "export_too_large",
      when: "More than EXPORT_MAX_JOBS jobs match; narrow the filters",
    },
  ],
});

export type JobsExport = z.infer<typeof exportJobs.response.schema>;

/**
 * A tech's personal monthly goal (B159): one standing amount per tech per business, shown as the
 * goal ring on My month.
 * Spec: agent-os/specs/2026-12-15-0110-monthly-goal
 */
export const setMonthlyGoal = defineRoute({
  id: "setMonthlyGoal",
  method: "put",
  path: "/v1/insights/goal",
  tag: "analytics",
  summary: "Set your own monthly earnings goal in one business. It shows on every month you open",
  access: "signed_in",
  body: z.object({
    businessId: z.uuid(),
    /** Whole cents, more than 0, at most MAX_MONTHLY_GOAL_CENTS. */
    goalCents: z.int().min(1).max(MAX_MONTHLY_GOAL_CENTS),
  }),
  response: { status: 200, schema: z.object({ goalCents: z.int() }) },
  errors: [
    { status: 400, code: "validation_failed", when: "businessId or goalCents is wrong" },
    { status: 404, code: "not_found", when: "The caller is not in the business" },
  ],
});

// Monthly archive and Excel export per settlement (F12, B71).
// Spec: agent-os/specs/2026-12-15-0800-monthly-archive

/** Most months the archive answers, newest first (10 years). */
export const HISTORY_MAX_MONTHS = 120;

/**
 * open: the month is not over, or a ledger move written in it (in the caller's scope) is not
 * settled yet. closed: the month is over and every such move is in a settlement.
 */
export const monthSettlementStates = ["open", "closed"] as const;

export const historyMonthSchema = z.object({
  month: monthSchema,
  /** Sum of amounts of jobs done in the month (as getMonthInsights). */
  revenueCents: z.int(),
  jobsDone: z.int(),
  /** Only in scope business, else null. */
  businessProfitCents: z.int().nullable(),
  /** Only in scope own, else null. */
  earningsCents: z.int().nullable(),
  settlement: z.enum(monthSettlementStates),
});
export type HistoryMonth = z.infer<typeof historyMonthSchema>;

export const listHistoryMonths = defineRoute({
  id: "listHistoryMonths",
  method: "get",
  path: "/v1/history/months",
  tag: "analytics",
  summary:
    "Every month since the business started, newest first, with its numbers and settlement open or closed: every job if you see all analytics, else only your own",
  access: "signed_in",
  query: z.object({ businessId: z.uuid() }),
  response: {
    status: 200,
    schema: z.object({
      /** IANA zone of the business; months follow it. */
      timeZone: z.string(),
      scope: z.enum(monthScopes),
      /** One line per year that has a month below, newest first: sums of its months. */
      years: z.array(z.object({ year: z.int(), revenueCents: z.int(), jobsDone: z.int().min(0) })),
      /** From the current month back to the business's first month, at most HISTORY_MAX_MONTHS. */
      months: z.array(historyMonthSchema),
    }),
  },
  errors: [
    { status: 400, code: "validation_failed", when: "businessId is wrong" },
    { status: 404, code: "not_found", when: "The caller is not in the business" },
  ],
});

export type HistoryMonths = z.infer<typeof listHistoryMonths.response.schema>;

export const exportSettlement = defineRoute({
  id: "exportSettlement",
  method: "get",
  path: "/v1/exports/settlements/{settlementId}",
  tag: "analytics",
  summary:
    "An Excel file of one closed settlement: its jobs, its ledger moves and its total. Your own, or any tech's if you see every balance. Read-only",
  access: "balance.view_own",
  params: z.object({ settlementId: z.uuid() }),
  query: z.object({ businessId: z.uuid() }),
  response: {
    status: 200,
    schema: z.object({
      /** The .xlsx file, base64. Sheets: Jobs, Moves, Summary. */
      fileBase64: z.base64(),
      mimeType: z.literal(XLSX_MIME_TYPE),
      settlement: settlementSchema,
      /** Jobs in the Jobs sheet: distinct jobs of the settled moves. */
      jobs: z.int().min(0),
    }),
  },
  errors: [
    { status: 400, code: "validation_failed", when: "settlementId or businessId is wrong" },
    {
      status: 403,
      code: "permission_denied",
      when: "The caller may not see balances (dispatcher: no balance.view_own)",
    },
    {
      status: 404,
      code: "not_found",
      when: "No such settlement in the business, or another tech's without seeing every balance",
    },
  ],
});

export type SettlementExport = z.infer<typeof exportSettlement.response.schema>;

export const analyticsRoutes = [
  getMonthInsights,
  setMonthlyGoal,
  exportJobs,
  listHistoryMonths,
  exportSettlement,
] as const;
