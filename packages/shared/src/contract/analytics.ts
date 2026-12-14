// Analytics routes and shapes: one month in numbers (F9).
// Spec: agent-os/specs/2026-12-14-2035-monthly-insights
// Joins apiRoutes (routes.ts) with its handler in the build step; the drift test needs both.
import { z } from "zod";
import { defineRoute } from "./route";

/** business: every job (caller holds analytics.view_all). own: only the caller's jobs. */
export const monthScopes = ["business", "own"] as const;

/** A month as `yyyy-mm`, read in the business time zone. */
export const monthSchema = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, "yyyy-mm");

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
    }),
  },
  errors: [
    { status: 400, code: "validation_failed", when: "businessId or month is wrong" },
    { status: 404, code: "not_found", when: "The caller is not in the business" },
  ],
});

export type MonthInsights = z.infer<typeof getMonthInsights.response.schema>;

export const analyticsRoutes = [getMonthInsights] as const;
