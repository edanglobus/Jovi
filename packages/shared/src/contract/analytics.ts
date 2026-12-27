// Analytics routes and shapes: one month in numbers (F9).
// Spec: agent-os/specs/2026-12-14-2035-monthly-insights
import { z } from "zod";
import { settleUpDaySchema } from "./identity";
import {
  cancelKinds,
  checkJobFilters,
  DAY_HOURS,
  jobFiltersSchema,
  jobNumberSchema,
  leadSources,
  listedTax,
  paymentMethods,
  WEEKDAYS,
} from "./jobs";
import { settlementSchema } from "./ledger";
import { defineRoute, pageOf, pageQuerySchema } from "./route";

/** business: every job (caller holds analytics.view_all). own: only the caller's jobs. */
export const monthScopes = ["business", "own"] as const;

/**
 * A month as `yyyy-mm`, read in the business time zone. Year 0000 is no date. Year 0001 is refused
 * too: a page reads months before the asked one and would reach year 0.
 */
export const monthSchema = z.string().regex(/^(?!000[01])\d{4}-(0[1-9]|1[0-2])$/, "yyyy-mm");

/** A month an answer reached back to from the asked one: may be in year 0001. */
const earlierMonthSchema = z.string().regex(/^(?!0000)\d{4}-(0[1-9]|1[0-2])$/, "yyyy-mm");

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

// Monthly breakdowns (F9, B191): 6-month revenue, profit by job type, revenue by tech, highlights.
// Spec: agent-os/specs/2026-12-15-1125-month-breakdowns

/** Months in the revenue trend: the asked month and the 5 before it. */
export const BREAKDOWN_TREND_MONTHS = 6;

/** Most highlight cards one month answers. */
export const MAX_HIGHLIGHTS = 3;

// B266: in jobs.ts since the job search filters by them too; named here as before.
export { DAY_HOURS, WEEKDAYS };

/** Rule-based highlights (no AI in V0), in this order when more than one applies. */
export const highlightKinds = [
  "top_job_type",
  "top_payment_method",
  "top_tech",
  "best_month",
] as const;

export const highlightSchema = z.discriminatedUnion("kind", [
  /** The job type with the most business profit, when profit > 0 and 2 or more types have done jobs. */
  z.object({
    kind: z.literal("top_job_type"),
    jobTypeId: z.uuid(),
    name: z.string(),
    profitCents: z.int(),
    jobsDone: z.int().min(1),
    /** Its share of the month's business profit, basis points (3800 = 38%), half up. */
    shareBasisPoints: z.int().min(0).max(10_000),
  }),
  /**
   * The payment method with the most revenue (ties: paymentMethods order), when revenue > 0 and
   * 2 or more methods have revenue (B192).
   */
  z.object({
    kind: z.literal("top_payment_method"),
    method: z.enum(paymentMethods),
    revenueCents: z.int(),
    /** The part of its revenue paid to techs (paid_to tech). */
    collectedByTechsCents: z.int(),
    jobsDone: z.int().min(1),
    /** Its share of the month's revenue, basis points, half up. */
    shareBasisPoints: z.int().min(0).max(10_000),
  }),
  /** The tech with the most revenue, when revenue > 0 and 2 or more techs have revenue. */
  z.object({
    kind: z.literal("top_tech"),
    techId: z.uuid(),
    name: z.string().nullable(),
    revenueCents: z.int(),
    jobsDone: z.int().min(1),
    /** Its share of the month's revenue, basis points, half up. */
    shareBasisPoints: z.int().min(0).max(10_000),
  }),
  /** The asked month has more revenue than each of the 5 before it, and one of them had some. */
  z.object({
    kind: z.literal("best_month"),
    month: monthSchema,
    revenueCents: z.int(),
  }),
]);
export type Highlight = z.infer<typeof highlightSchema>;

export const getMonthBreakdowns = defineRoute({
  id: "getMonthBreakdowns",
  method: "get",
  path: "/v1/insights/breakdowns",
  tag: "analytics",
  summary:
    "One month broken down for one business: 6-month revenue, profit by job type, revenue by tech, payment method, lead source, weekday and hour, and highlights. Every job if you see all analytics, else only your own",
  access: "signed_in",
  query: z.object({ businessId: z.uuid(), month: monthSchema.optional() }),
  response: {
    status: 200,
    schema: z.object({
      /** IANA zone of the business; months follow it. */
      timeZone: z.string(),
      /** The month asked, or the business's current month. */
      month: monthSchema,
      scope: z.enum(monthScopes),
      /** The month and the 5 before, oldest first: revenue of jobs done (as getMonthInsights). */
      revenueByMonth: z
        .array(z.object({ month: earlierMonthSchema, revenueCents: z.int() }))
        .length(BREAKDOWN_TREND_MONTHS),
      /** The month of revenueByMonth with the most revenue (latest on a tie); null when all are 0. */
      bestMonth: earlierMonthSchema.nullable(),
      /**
       * Business profit (business share minus parts the business paid) of done jobs per job type,
       * most first, then name, then id; no row for 0 jobs. Only in scope business, else null.
       */
      profitByJobType: z
        .array(
          z.object({
            jobTypeId: z.uuid(),
            name: z.string(),
            jobsDone: z.int().min(1),
            profitCents: z.int(),
          }),
        )
        .nullable(),
      /**
       * Revenue of done jobs per tech, most first, then name, then id. techId null: done jobs with
       * no tech, one line. In scope own only the caller's line.
       */
      byTech: z.array(
        z.object({
          techId: z.uuid().nullable(),
          name: z.string().nullable(),
          jobsDone: z.int().min(1),
          revenueCents: z.int(),
        }),
      ),
      /**
       * Revenue of done jobs per payment method (B192), most first, then paymentMethods order, the
       * null line last; no row for 0 jobs. collectedByTechsCents: the part paid to the tech.
       */
      byPaymentMethod: z.array(
        z.object({
          method: z.enum(paymentMethods).nullable(),
          jobsDone: z.int().min(1),
          revenueCents: z.int(),
          collectedByTechsCents: z.int(),
        }),
      ),
      /**
       * Revenue of done jobs per lead source (B192), most first, then leadSources order; one
       * leadSource null line ("not set") last; no row for 0 jobs.
       */
      byLeadSource: z.array(
        z.object({
          leadSource: z.enum(leadSources).nullable(),
          jobsDone: z.int().min(1),
          revenueCents: z.int(),
        }),
      ),
      /**
       * Done jobs per weekday of the job time (scheduled, else created) in the business time
       * zone, 0 (Sunday) to 6, 0 when none (B192).
       */
      byWeekday: z
        .array(
          z.object({
            weekday: z
              .int()
              .min(0)
              .max(WEEKDAYS - 1),
            jobsDone: z.int().min(0),
            revenueCents: z.int(),
          }),
        )
        .length(WEEKDAYS),
      /** Done jobs per hour of the job time in the business time zone, 0 to 23 (B192). */
      byHour: z
        .array(
          z.object({
            hour: z
              .int()
              .min(0)
              .max(DAY_HOURS - 1),
            jobsDone: z.int().min(0),
            revenueCents: z.int(),
          }),
        )
        .length(DAY_HOURS),
      /** At most MAX_HIGHLIGHTS, in highlightKinds order; empty in scope own. */
      highlights: z.array(highlightSchema).max(MAX_HIGHLIGHTS),
    }),
  },
  errors: [
    { status: 400, code: "validation_failed", when: "businessId or month is wrong" },
    { status: 404, code: "not_found", when: "The caller is not in the business" },
  ],
});

export type MonthBreakdowns = z.infer<typeof getMonthBreakdowns.response.schema>;

// Monthly breakdown by city or area (F9, B242): the job's picked place, city else ZIP, never the
// street or point. Its own route so the B191 answer (and its web fakes) stays as it is.
// Spec: agent-os/specs/2026-12-19-0105-month-by-area

export const getMonthByArea = defineRoute({
  id: "getMonthByArea",
  method: "get",
  path: "/v1/insights/areas",
  tag: "analytics",
  summary:
    "One month's done jobs and revenue by area (city, else ZIP) for one business. Every job if you see all analytics, else only your own",
  access: "signed_in",
  query: z.object({ businessId: z.uuid(), month: monthSchema.optional() }),
  response: {
    status: 200,
    schema: z.object({
      /** IANA zone of the business; months follow it. */
      timeZone: z.string(),
      /** The month asked, or the business's current month. */
      month: monthSchema,
      scope: z.enum(monthScopes),
      /**
       * Revenue of done jobs per area, most first, then area A to Z; no row for 0 jobs. area null:
       * one "no area" line, last (typed address, no city or ZIP, or customer erased).
       */
      byArea: z.array(
        z.object({
          area: z.string().nullable().describe("The job's city, else ZIP; null when none"),
          jobsDone: z.int().min(1),
          revenueCents: z.int(),
        }),
      ),
    }),
  },
  errors: [
    { status: 400, code: "validation_failed", when: "businessId or month is wrong" },
    { status: 404, code: "not_found", when: "The caller is not in the business" },
  ],
});

export type MonthByArea = z.infer<typeof getMonthByArea.response.schema>;

// Owner insights (B458): the month of the business, or of one tech in it, for the v4 Insights pages.
// One answer draws the whole page; words live in i18n, the API sends each title's kind and values.
// Spec: agent-os/specs/2026-12-23-0004-owner-insights-api

/** A row with fewer done jobs than this is shown but never named the best. */
export const MIN_JOBS_TO_NAME = 3;

/** Done jobs a business needs, ever, before Insights shows charts. */
export const MIN_JOBS_FOR_CHARTS = 10;

/** Months the busy hours count: the asked month and the 2 before it. */
export const BUSY_MONTHS = 3;

/** Hours in one busy hours block; blocks start at 0, 2, 4 ... 22. */
export const BUSY_BLOCK_HOURS = 2;

/** Columns of the techs table that can hold a best number. */
export const techBestColumns = ["jobs", "average", "canceled", "kept"] as const;

/** keptCents + techPayCents + partsCents = chargedCents, always. */
export const insightNumbersSchema = z.object({
  /** Sum of amounts of done jobs. */
  chargedCents: z.int(),
  /** Business share less the parts the business paid; below 0 when parts cost more. */
  keptCents: z.int(),
  /** Techs' share less the parts they paid. */
  techPayCents: z.int(),
  /** Every part line, whoever paid. */
  partsCents: z.int(),
  jobsDone: z.int().min(0),
  /** Every canceled job, "Made by mistake" too (as getMonthInsights). */
  jobsCanceled: z.int().min(0),
  /** chargedCents / jobsDone, half up; null with no job done. */
  averageCents: z.int().nullable(),
  /** Canceled / (done + canceled) in basis points, half up; null with none closed. */
  cancelRateBasisPoints: z.int().nullable(),
});
export type InsightNumbers = z.infer<typeof insightNumbersSchema>;

const dayOfMonth = z.int().min(1).max(31);
const nothingToName = [
  /** Jobs were done, but no row has enough of them (MIN_JOBS_TO_NAME) to be named. */
  z.object({ kind: z.literal("not_enough_jobs") }),
  z.object({ kind: z.literal("no_jobs") }),
] as const;

// Spec: agent-os/specs/2026-12-27-0930-import-past-jobs (B855)
const keptUnknownJobs = z
  .int()
  .min(0)
  .optional()
  .describe("Imported jobs whose file doesn't say what was kept: keptCents leaves them out");

export const ownerInsightsSchema = z.object({
  /** IANA zone of the business; days, hours and months follow it. */
  timeZone: z.string(),
  /** The month asked, or the business's current month. */
  month: monthSchema,
  /** The month is still running: numbers go up to today. */
  isRunning: z.boolean(),
  /** Last day the numbers count: today's day in a running month, else the month's last day. */
  throughDay: dayOfMonth,
  /** The tech asked for; null: the whole business. Never says the tech works elsewhere. */
  tech: z
    .object({
      techId: z.uuid(),
      /** null: erased in this business. */
      name: z.string().nullable(),
      /** Their own percent, also while turned off; null: none set, or they left (membership deleted). */
      techPercent: z.int().min(0).max(100).nullable(),
    })
    .nullable(),
  numbers: insightNumbersSchema,
  taxToHandOverCents: z
    .int()
    .min(0)
    .nullable()
    .optional()
    .describe(
      "The tax on top of the month's done jobs, not in chargedCents: the business pays it to the state. Null for one tech",
    ),
  keptUnknownJobs,
  /**
   * The month before, day 1 to throughDay (its last day when it is shorter); a finished month
   * gets the whole month before. null: no job was done or canceled in the whole month before.
   */
  before: z
    .object({ month: earlierMonthSchema, throughDay: dayOfMonth, numbers: insightNumbersSchema })
    .nullable(),
  /** Kept so far plus booked jobs with a quoted price; null in a finished month. */
  expected: z
    .object({
      /** numbers.keptCents + each priced booked job less the usual pay. Parts are not known yet. */
      keptCents: z.int(),
      /** Booked jobs with a quoted price: the ones added. */
      jobsAdded: z.int().min(0),
      /** Booked jobs with no quoted price: not added. */
      jobsWithoutPrice: z.int().min(0),
    })
    .nullable(),
  /** The money kept as running totals: each day holds everything up to and with that day. */
  keptByDay: z.object({
    /** Day 1 to throughDay. */
    month: z.array(z.object({ day: dayOfMonth, keptCents: z.int() })),
    /** throughDay to the last day, with booked jobs added; empty in a finished month. */
    booked: z.array(z.object({ day: dayOfMonth, keptCents: z.int() })),
    /** Every day of the month before; empty when `before` is null. */
    before: z.array(z.object({ day: dayOfMonth, keptCents: z.int() })),
  }),
  whereMoneyWent: z.object({
    title: z.discriminatedUnion("kind", [
      /** "You keep $55 of every $100 you charge": 5500, half up. */
      z.object({ kind: z.literal("kept_share"), keptBasisPoints: z.int().min(1).max(10_000) }),
      /** Nothing charged, or nothing kept of it. */
      z.object({ kind: z.literal("nothing_kept") }),
    ]),
    /** The asked month and the 5 before, oldest first. */
    months: z
      .array(insightNumbersSchema.extend({ month: earlierMonthSchema }))
      .length(BREAKDOWN_TREND_MONTHS),
    /** The one with the most kept (latest on a tie); null when it has under MIN_JOBS_TO_NAME jobs or kept 0 or less. */
    bestMonth: earlierMonthSchema.nullable(),
  }),
  jobTypes: z.object({
    /** null: no type kept more than 0, so none is the best. */
    title: z
      .discriminatedUnion("kind", [
        /** "Lockouts bring the most. A safe opening keeps you 2.8 times more per job." */
        z.object({
          kind: z.literal("most_kept_and_best_per_job"),
          mostKeptId: z.uuid(),
          bestPerJobId: z.uuid(),
          /** Its kept per job against mostKeptId's, in tenths (28 = 2.8 times), half up. */
          timesTenths: z.int().min(11),
        }),
        z.object({ kind: z.literal("most_kept"), mostKeptId: z.uuid() }),
        ...nothingToName,
      ])
      .nullable(),
    /** Up to 2 types with the most jobs: "Mostly lockouts and car keys". */
    mostDoneIds: z.array(z.uuid()).max(2),
    /** Most kept first, then name, then id. Versions of a renamed type are one row (B238). */
    rows: z.array(
      z.object({
        jobTypeId: z.uuid(),
        name: z.string(),
        jobsDone: z.int().min(1),
        keptCents: z.int(),
        /** Half up, over the jobs whose money kept is known. */
        keptPerJobCents: z.int(),
        keptUnknownJobs,
        isBestPerJob: z.boolean(),
      }),
    ),
  }),
  /** Only for the whole business; null for one tech. */
  techs: z
    .object({
      title: z.discriminatedUnion("kind", [
        /** "Dani brought in the most. Carlos has the biggest average job." May be the same tech. */
        z.object({
          kind: z.literal("most_charged"),
          techId: z.uuid(),
          biggestAverageTechId: z.uuid(),
        }),
        /** Only one tech did jobs: nothing to compare. */
        z.object({ kind: z.literal("one_tech"), techId: z.uuid() }),
        ...nothingToName,
      ]),
      /** Techs with a done or canceled job. Most kept first, then name, then id; techId null last. */
      rows: z.array(
        insightNumbersSchema.extend({
          /** null: jobs closed with no tech, one row. */
          techId: z.uuid().nullable(),
          name: z.string().nullable(),
          /** Columns where this row holds the best number; more rows can share one. */
          best: z.array(z.enum(techBestColumns)),
        }),
      ),
    })
    .nullable(),
  /** Only for one tech, next to the others of this business; null for the whole business. */
  nextToTechs: z
    .object({
      /**
       * Averages over every tech with a done or canceled job, and always this one. null when
       * fewer than two techs have such a job.
       */
      team: z
        .object({
          techs: z.int().min(2),
          /** Done jobs per tech in tenths (290 = 29), half up. */
          jobsDoneTenths: z.int(),
          /** Canceled jobs per tech in tenths (17 = 1.7), half up. */
          jobsCanceledTenths: z.int(),
          /** Charged per done job of all these techs, half up; null with no job done. */
          averageCents: z.int().nullable(),
          /** This tech against the team: "More jobs than the team average, and a bigger bill". */
          jobs: z.enum(["more", "same", "fewer"]),
          /** null: this tech did no job. */
          bill: z.enum(["bigger", "same", "smaller"]).nullable(),
        })
        .nullable(),
      sameJob: z.object({
        title: z.discriminatedUnion("kind", [
          /** The job type with the biggest price difference, above or below the others. */
          z.object({
            kind: z.enum(["charges_more", "charges_less"]),
            jobTypeId: z.uuid(),
            differenceCents: z.int().min(1),
          }),
          z.object({ kind: z.literal("same_price") }),
          ...nothingToName,
        ]),
        /** This tech's job types: most jobs first, then name, then id. */
        rows: z.array(
          z.object({
            jobTypeId: z.uuid(),
            name: z.string(),
            jobsDone: z.int().min(1),
            /** Average charged, half up. */
            averageCents: z.int(),
            /** The other techs together; null when they did none. */
            othersAverageCents: z.int().nullable(),
            /** This tech or the others have fewer than MIN_JOBS_TO_NAME: "Too few to compare". */
            isTooFew: z.boolean(),
          }),
        ),
      }),
    })
    .nullable(),
  /** Done jobs by start (scheduled, else created) over BUSY_MONTHS months, no canceled ones. */
  busyHours: z.object({
    fromMonth: earlierMonthSchema,
    title: z.discriminatedUnion("kind", [
      /** "Friday, 4 to 8 PM": the two touching blocks of one day with the most jobs. */
      z.object({
        kind: z.literal("busiest"),
        weekday: z
          .int()
          .min(0)
          .max(WEEKDAYS - 1),
        fromHour: z
          .int()
          .min(0)
          .max(DAY_HOURS - 2 * BUSY_BLOCK_HOURS),
        /** Not counted itself; 24 is midnight. */
        toHour: z
          .int()
          .min(2 * BUSY_BLOCK_HOURS)
          .max(DAY_HOURS),
        jobs: z.int().min(MIN_JOBS_TO_NAME),
        /** The part of numbers.jobsDone that started in those hours. */
        jobsInMonth: z.int().min(0),
      }),
      ...nothingToName,
    ]),
    /** Every block of the week: weekday 0 (Sunday) to 6, then startHour 0 to 22. */
    blocks: z
      .array(
        z.object({
          weekday: z
            .int()
            .min(0)
            .max(WEEKDAYS - 1),
          startHour: z
            .int()
            .min(0)
            .max(DAY_HOURS - 1),
          jobs: z.int().min(0),
        }),
      )
      .length((WEEKDAYS * DAY_HOURS) / BUSY_BLOCK_HOURS),
  }),
  /** Canceled jobs of the month, without "Made by mistake". */
  gotAway: z.object({
    jobs: z.int().min(0),
    /** Sum of their quoted prices. */
    quotedCents: z.int().min(0),
    /** Counted in jobs, add no money. */
    jobsWithoutPrice: z.int().min(0),
    /** Most money first, then most jobs, then cancelKinds order. */
    byReason: z.array(
      z.object({
        reason: z.enum(cancelKinds).exclude(["made_by_mistake"]),
        jobs: z.int().min(1),
        quotedCents: z.int().min(0),
        jobsWithoutPrice: z.int().min(0),
      }),
    ),
  }),
  areas: z.object({
    /** null: no named area kept more than 0, so none is the best. */
    title: z
      .discriminatedUnion("kind", [
        z.object({ kind: z.literal("most_kept"), area: z.string(), keptCents: z.int() }),
        ...nothingToName,
      ])
      .nullable(),
    /** Most kept first, then area A to Z; area null ("no area", as getMonthByArea) last. */
    rows: z.array(
      z.object({
        area: z.string().nullable(),
        jobsDone: z.int().min(1),
        chargedCents: z.int(),
        keptCents: z.int(),
        /** Half up, over the jobs whose money kept is known. */
        keptPerJobCents: z.int(),
        keptUnknownJobs,
      }),
    ),
  }),
  leadSources: z.object({
    title: z.discriminatedUnion("kind", [
      z.object({ kind: z.literal("most_jobs"), leadSource: z.enum(leadSources), jobs: z.int() }),
      ...nothingToName,
    ]),
    /** Most jobs first, then most charged, then leadSources order; null ("not set") last. */
    rows: z.array(
      z.object({
        leadSource: z.enum(leadSources).nullable(),
        jobsDone: z.int().min(1),
        chargedCents: z.int(),
      }),
    ),
  }),
  /** Who the customer paid. The two sums add up to numbers.chargedCents. */
  payments: z.object({
    paidToTechsCents: z.int(),
    paidToBusinessCents: z.int(),
    /** Most charged first, then paymentMethods order; null last. */
    rows: z.array(
      z.object({
        method: z.enum(paymentMethods).nullable(),
        jobsDone: z.int().min(1),
        chargedCents: z.int(),
      }),
    ),
  }),
  /**
   * Set while the business has done fewer than MIN_JOBS_FOR_CHARTS jobs, ever: the page shows
   * these and no charts. null after that, and for one tech.
   */
  firstJobs: z
    .object({
      jobsDone: z
        .int()
        .min(0)
        .max(MIN_JOBS_FOR_CHARTS - 1),
      jobsToGo: z.int().min(1).max(MIN_JOBS_FOR_CHARTS),
      /** Sums over all of them, whatever the month. */
      chargedCents: z.int(),
      keptCents: z.int(),
      /** The one job with the most kept, "A rekey kept you the most"; null on a tie, under 2, or 0 or less. */
      mostKeptJobId: z.uuid().nullable(),
      /** Last closed first. No customer and no address. */
      jobs: z
        .array(
          z.object({
            jobId: z.uuid(),
            jobTypeName: z.string(),
            techId: z.uuid().nullable(),
            techName: z.string().nullable(),
            closedAt: z.iso.datetime(),
            keptCents: z.int(),
            keptUnknown: z
              .boolean()
              .optional()
              .describe("true: imported, and its file doesn't say what was kept (B855)"),
          }),
        )
        .max(MIN_JOBS_FOR_CHARTS - 1),
    })
    .nullable(),
});
export type OwnerInsights = z.infer<typeof ownerInsightsSchema>;

export const getOwnerInsights = defineRoute({
  id: "getOwnerInsights",
  method: "get",
  path: "/v1/insights/owner",
  tag: "analytics",
  summary:
    "The Insights page of one business, or of one tech in it (techId): what was charged, kept, paid to techs and spent on parts, against the same days of the month before, with job types, techs, areas, busy hours, canceled jobs and what booked jobs should add",
  access: "analytics.view_all",
  query: z.object({
    businessId: z.uuid(),
    month: monthSchema.optional(),
    techId: z.uuid().optional(),
  }),
  response: { status: 200, schema: ownerInsightsSchema },
  errors: [
    {
      status: 400,
      code: "validation_failed",
      when: "businessId, month or techId is wrong, or month is after the business's current month (path month)",
    },
    {
      status: 403,
      code: "permission_denied",
      when: "The caller may not see every analytics (no analytics.view_all), checked live",
    },
    {
      status: 404,
      code: "not_found",
      when: "The caller is not in the business, or the tech never was; the same answer for a tech of another business",
    },
  ],
});

// Customers who come back (B464): the page behind the v4 Insights, and the customers to call again.
// Spec: agent-os/specs/2026-12-23-0007-returning-customers-api

/** A first job counts as come back when the customer's next finished job is within these months. */
export const COME_BACK_MONTHS = 2;

/** First jobs of these many months are in the come back rate; the last is 3 before the asked one. */
export const COME_BACK_RATE_MONTHS = 3;

/** A customer with no finished job for this long is quiet. */
export const QUIET_MONTHS = 3;

/** Finished jobs a customer needs to be a best customer or one to call again. */
export const MIN_JOBS_OF_GOOD_CUSTOMER = 2;

/** Most rows of the best customers card. */
export const MAX_BEST_CUSTOMERS = 5;

/** Most customers one call again answer lists; `total` still counts all. */
export const MAX_CALL_AGAIN = 100;

/** Finished jobs only; a canceled job is in none of these numbers. */
export const customerNumbersSchema = z.object({
  jobsDone: z.int().min(0),
  chargedCents: z.int(),
  /** Business share less the parts the business paid; below 0 when parts cost more. */
  keptCents: z.int(),
  keptUnknownJobs,
  /** chargedCents / jobsDone, half up; null with no job. */
  averageCents: z.int().nullable(),
});
export type CustomerNumbers = z.infer<typeof customerNumbersSchema>;

/** The two add up to the month's done jobs, charged and kept in getOwnerInsights. */
const newAndReturning = {
  /** Jobs whose customer had a finished job in this business before. */
  cameBack: customerNumbersSchema,
  /** Each customer's first finished job in this business. */
  new: customerNumbersSchema,
};

const comeBackCounts = {
  /** Customers whose first finished job was in the rate's months. */
  firstJobs: z.int().min(1),
  /** Those with another finished job within COME_BACK_MONTHS. */
  cameBack: z.int().min(0),
  /** cameBack / firstJobs in basis points (3500 = 35%), half up. */
  rateBasisPoints: z.int().min(0).max(10_000),
};

export const returningCustomersSchema = z.object({
  /** IANA zone of the business; days and months follow it. */
  timeZone: z.string(),
  /** The month asked, or the business's current month. */
  month: monthSchema,
  /** The month is still running: numbers go up to today. */
  isRunning: z.boolean(),
  /** Last day the numbers count: today's day in a running month, else the month's last day. */
  throughDay: dayOfMonth,
  /** The business did MIN_JOBS_FOR_CHARTS jobs or more, ever. false: show no charts. */
  hasCharts: z.boolean(),
  numbers: z.object(newAndReturning),
  /** The same days of the month before, as getOwnerInsights; null when it had no finished job. */
  before: z
    .object({ month: earlierMonthSchema, throughDay: dayOfMonth, ...newAndReturning })
    .nullable(),
  /** Kept from past customers so far, plus their booked jobs; null in a finished month. */
  expected: ownerInsightsSchema.shape.expected,
  /** Kept from past customers as running totals, as getOwnerInsights. */
  keptByDay: ownerInsightsSchema.shape.keptByDay,
  newAndReturning: z.object({
    title: z.discriminatedUnion("kind", [
      /** "23 of every 100 jobs are from past customers, same as November". */
      z.object({
        kind: z.literal("share"),
        /** Jobs from past customers of all done jobs, half up. */
        shareBasisPoints: z.int().min(0).max(10_000),
        /** Against `before`, in whole percents; null when `before` has under MIN_JOBS_TO_NAME jobs. */
        against: z.enum(["more", "same", "fewer"]).nullable(),
      }),
      ...nothingToName,
    ]),
    /** The asked month and the 5 before, oldest first. */
    months: z
      .array(z.object({ month: earlierMonthSchema, cameBack: z.int().min(0), new: z.int().min(0) }))
      .length(BREAKDOWN_TREND_MONTHS),
  }),
  /** First jobs of COME_BACK_RATE_MONTHS months, all old enough, and who came back in time. */
  comeBackRate: z.object({
    fromMonth: earlierMonthSchema,
    toMonth: earlierMonthSchema,
    firstJobs: z.int().min(0),
    cameBack: z.int().min(0),
    /** null with no first job. */
    rateBasisPoints: z.int().min(0).max(10_000).nullable(),
    /** By the type of the first job. Highest rate first, then most first jobs, name, id. */
    jobTypes: z.object({
      /** null: nobody came back, so no type is the best. */
      title: z
        .discriminatedUnion("kind", [
          /** "After a smart lock install, 35 of 100 customers come back". */
          z.object({
            kind: z.literal("comes_back_most"),
            jobTypeId: z.uuid(),
            rateBasisPoints: z.int().min(1).max(10_000),
          }),
          ...nothingToName,
        ])
        .nullable(),
      /** Versions of a renamed type are one row (B238). */
      rows: z.array(z.object({ jobTypeId: z.uuid(), name: z.string(), ...comeBackCounts })),
    }),
    /** By the tech on the first job, in the same order; techId null (no tech) last. */
    techs: z.object({
      /** null: nobody came back, so no tech is the best. */
      title: z
        .discriminatedUnion("kind", [
          /** "Customers come back most after Carlos". */
          z.object({ kind: z.literal("comes_back_most"), techId: z.uuid() }),
          /** Only one tech did first jobs: nothing to compare. */
          z.object({ kind: z.literal("one_tech"), techId: z.uuid() }),
          ...nothingToName,
        ])
        .nullable(),
      rows: z.array(
        z.object({
          techId: z.uuid().nullable(),
          /** null: no tech, or erased in this business. */
          name: z.string().nullable(),
          ...comeBackCounts,
        }),
      ),
    }),
  }),
  /** How many listCallAgain has in total, today, whatever the month. */
  callAgain: z.int().min(0),
  /**
   * Customers with MIN_JOBS_OF_GOOD_CUSTOMER or more finished jobs up to the month's last day,
   * without erased ones. null: the caller has no customer.view.
   */
  bestCustomers: z
    .object({
      title: z.discriminatedUnion("kind", [
        /** "Hill Country Rentals used you 9 times". */
        z.object({
          kind: z.literal("used_most"),
          customerId: z.uuid(),
          jobsDone: z.int().min(MIN_JOBS_TO_NAME),
        }),
        ...nothingToName,
      ]),
      /** Most jobs first, then most charged, then id. */
      rows: z
        .array(
          z.object({
            customerId: z.uuid(),
            /** null: saved without a name. */
            name: z.string().nullable(),
            jobsDone: z.int().min(MIN_JOBS_OF_GOOD_CUSTOMER),
            chargedCents: z.int(),
            /** When their last finished job was closed. */
            lastJobAt: z.iso.datetime(),
          }),
        )
        .max(MAX_BEST_CUSTOMERS),
    })
    .nullable(),
});
export type ReturningCustomers = z.infer<typeof returningCustomersSchema>;

export const getReturningCustomers = defineRoute({
  id: "getReturningCustomers",
  method: "get",
  path: "/v1/insights/returning-customers",
  tag: "analytics",
  summary:
    "Customers who come back to one business: what past customers brought this month next to new ones, how many come back within 2 months by job type and tech of the first job, and the best customers (only with customer.view)",
  access: "analytics.view_all",
  query: z.object({ businessId: z.uuid(), month: monthSchema.optional() }),
  response: { status: 200, schema: returningCustomersSchema },
  errors: [
    {
      status: 400,
      code: "validation_failed",
      when: "businessId or month is wrong, or month is after the business's current month (path month)",
    },
    {
      status: 403,
      code: "permission_denied",
      when: "The caller may not see every analytics (no analytics.view_all), checked live",
    },
    { status: 404, code: "not_found", when: "The caller is not in the business" },
  ],
});

export const callAgainSchema = z.object({
  /** IANA zone of the business: "last in August" follows it. */
  timeZone: z.string(),
  /** Every customer to call again, also past MAX_CALL_AGAIN. */
  total: z.int().min(0),
  /** Most charged first, then most jobs, then id. */
  customers: z
    .array(
      z.object({
        customerId: z.uuid(),
        /** null: saved without a name. */
        name: z.string().nullable(),
        phone: z.string().describe("E.164"),
        jobsDone: z.int().min(MIN_JOBS_OF_GOOD_CUSTOMER),
        /** When their last finished job was closed. */
        lastJobAt: z.iso.datetime(),
      }),
    )
    .max(MAX_CALL_AGAIN),
});
export type CallAgain = z.infer<typeof callAgainSchema>;

export const listCallAgain = defineRoute({
  id: "listCallAgain",
  method: "get",
  path: "/v1/insights/call-again",
  tag: "analytics",
  summary:
    "Good customers who went quiet, as of today: 2 or more finished jobs, none in the last 3 months and nothing booked. Needs analytics.view_all too",
  access: "customer.view",
  query: z.object({ businessId: z.uuid() }),
  response: { status: 200, schema: callAgainSchema },
  errors: [
    { status: 400, code: "validation_failed", when: "businessId is wrong" },
    {
      status: 403,
      code: "permission_denied",
      when: "The caller has no customer.view or no analytics.view_all, checked live",
    },
    { status: 404, code: "not_found", when: "The caller is not in the business" },
  ],
});

// Money to act on (B463): what customers still owe by age, and the last estimates by their answer.
// Both are as of today, whatever month Insights shows.
// Spec: agent-os/specs/2026-12-24-0530-insights-to-act-on

/** Oldest age, in business days since the invoice was sent, of the first two groups. */
export const UNPAID_NEW_DAYS = 7;
export const UNPAID_MONTH_DAYS = 30;

/** 0 to UNPAID_NEW_DAYS, then to UNPAID_MONTH_DAYS, then older. */
export const unpaidAges = ["week", "month", "older"] as const;

/** How many of the last sent estimates are counted, one per job. */
export const MAX_ESTIMATES_COUNTED = 10;

/** became_job: approved, or the job is done. declined: declined, or the job was canceled. */
export const estimateResults = ["became_job", "waiting", "declined"] as const;

export const moneyToActOnSchema = z.object({
  /** IANA zone of the business; ages count its days. */
  timeZone: z.string(),
  unpaid: z.object({
    title: z.discriminatedUnion("kind", [
      /** "$1,240 is waiting, $420 for over a month"; olderCents is 0 when nothing is that old. */
      z.object({ kind: z.literal("waiting"), totalCents: z.int(), olderCents: z.int() }),
      z.object({ kind: z.literal("nothing_unpaid") }),
    ]),
    invoices: z.int().min(0),
    /** The same as the Jobs table's unpaid total with no filter. */
    totalCents: z.int().min(0),
    /** Every age in unpaidAges order, also with 0; they add up to the total. */
    ages: z
      .array(
        z.object({
          age: z.enum(unpaidAges),
          invoices: z.int().min(0),
          totalCents: z.int().min(0),
        }),
      )
      .length(unpaidAges.length),
  }),
  estimates: z.object({
    title: z.discriminatedUnion("kind", [
      /** "6 of your last 10 became jobs". */
      z.object({
        kind: z.literal("became_jobs"),
        becameJobs: z.int().min(0),
        counted: z.int().min(1).max(MAX_ESTIMATES_COUNTED),
      }),
      z.object({ kind: z.literal("no_estimates") }),
    ]),
    /** Every result in estimateResults order, also with 0; they add up to `counted`. */
    results: z
      .array(
        z.object({
          result: z.enum(estimateResults),
          estimates: z.int().min(0).max(MAX_ESTIMATES_COUNTED),
          totalCents: z.int().min(0),
        }),
      )
      .length(estimateResults.length),
  }),
});
export type MoneyToActOn = z.infer<typeof moneyToActOnSchema>;

export const getMoneyToActOn = defineRoute({
  id: "getMoneyToActOn",
  method: "get",
  path: "/v1/insights/money-to-act-on",
  tag: "analytics",
  summary:
    "Money to act on in one business, as of today: unpaid invoices by age, and how many of the last 10 sent estimates became jobs, wait or were declined",
  access: "analytics.view_all",
  query: z.object({ businessId: z.uuid() }),
  response: { status: 200, schema: moneyToActOnSchema },
  errors: [
    { status: 400, code: "validation_failed", when: "businessId is wrong" },
    {
      status: 403,
      code: "permission_denied",
      when: "The caller may not see every analytics (no analytics.view_all), checked live",
    },
    { status: 404, code: "not_found", when: "The caller is not in the business" },
  ],
});

// A tech's own month and week (B459): what they earned by day, week and job type in one business, for
// the v4 My month and My week. Only the caller's own jobs, whatever they may see of others.
// Spec: agent-os/specs/2026-12-23-0031-tech-pay-days

const ownNumbersSchema = z.object({
  /** The caller's tech share less the parts they paid, of done jobs. Can be below 0 (shared loss). */
  earningsCents: z.int(),
  jobsDone: z.int().min(0),
  jobsCanceled: z.int().min(0),
  /** Days with a done job, by closed_at in the business time zone. */
  daysWorked: z.int().min(0),
  /** earningsCents / jobsDone, half up; null with no job done. */
  averageEarningsCents: z.int().nullable(),
  /** earningsCents / daysWorked, half up; null with no day worked. */
  earningsPerDayCents: z.int().nullable(),
});

/** One done job and how its pay adds up. No customer and no address. */
export const ownJobPaySchema = z.object({
  jobId: z.uuid(),
  jobTypeName: z.string(),
  closedAt: z.iso.datetime(),
  /** The price before tax, as last closed or corrected. */
  amountCents: z.int(),
  /** Every part line, whoever paid; it comes off before the split. */
  partsCents: z.int().min(0),
  /** The percent saved on this job. */
  techPercent: z.int().min(0).max(100),
  /** techPercent of (amountCents - partsCents), as the close or correction saved it. */
  earningsCents: z.int(),
});
export type OwnJobPay = z.infer<typeof ownJobPaySchema>;

/** Running total: everything earned up to and with that day. */
const earningsLine = z.array(z.object({ day: dayOfMonth, earningsCents: z.int() }));

export const ownMonthSchema = z.object({
  /** IANA zone of the business; days and months follow it. */
  timeZone: z.string(),
  /** The month asked, or the business's current month. */
  month: monthSchema,
  /** The month is still running: numbers go up to today. */
  isRunning: z.boolean(),
  /** Last day the numbers count: today's day in a running month, else the month's last day. */
  throughDay: dayOfMonth,
  /** The caller's share now, for a job with no percent of its own: theirs, else the business default. */
  techPercent: z.int().min(0).max(100),
  numbers: ownNumbersSchema,
  /**
   * The same days of the month before, as getOwnerInsights. null: the caller had no done or
   * canceled job in the whole month before.
   */
  before: z
    .object({ month: earlierMonthSchema, throughDay: dayOfMonth, numbers: ownNumbersSchema })
    .nullable(),
  /** Earned so far plus the caller's booked jobs with a quoted price; null in a finished month. */
  expected: z
    .object({
      /** Parts are not known yet, so they are not taken off. */
      earningsCents: z.int(),
      /** Booked jobs with a quoted price: the ones added. */
      jobsAdded: z.int().min(0),
      /** Booked jobs with no quoted price: not added. */
      jobsWithoutPrice: z.int().min(0),
    })
    .nullable(),
  earningsByDay: z.object({
    /** Day 1 to throughDay. */
    month: earningsLine,
    /** throughDay to the last day, with booked jobs added; empty in a finished month. */
    booked: earningsLine,
    /** Every day of the month before; empty when `before` is null. */
    before: earningsLine,
  }),
  days: z.object({
    /** The day with the most earned (latest on a tie); null when it has under MIN_JOBS_TO_NAME jobs or earned 0 or less. */
    bestDay: dayOfMonth.nullable(),
    /** Day 1 to throughDay, each day once. jobsDone 0: no pay that day, not a day of $0 pay. */
    rows: z.array(z.object({ day: dayOfMonth, earningsCents: z.int(), jobsDone: z.int().min(0) })),
  }),
  jobTypes: z.object({
    /** null: no type with enough jobs paid more than 0. */
    title: z
      .discriminatedUnion("kind", [
        /** "Smart lock installs pay you $77 a job". */
        z.object({
          kind: z.literal("pays_best"),
          jobTypeId: z.uuid(),
          averageEarningsCents: z.int().min(1),
        }),
        ...nothingToName,
      ])
      .nullable(),
    /** Most per job first, then most earned, name, id. Versions of a renamed type are one row (B238). */
    rows: z.array(
      z.object({
        jobTypeId: z.uuid(),
        /** The same type has the same key in every business: Compare matches rows by it. */
        key: z.string(),
        name: z.string(),
        jobsDone: z.int().min(1),
        earningsCents: z.int(),
        /** Half up. */
        averageEarningsCents: z.int(),
        /** Fewer than MIN_JOBS_TO_NAME jobs: "too few to compare". */
        isTooFew: z.boolean(),
      }),
    ),
  }),
  /** The asked month and the 5 before, oldest first; a month before is always whole. */
  months: z
    .array(ownNumbersSchema.extend({ month: earlierMonthSchema }))
    .length(BREAKDOWN_TREND_MONTHS),
  /** The one with the most earned, by the same rule as bestDay. */
  bestMonth: earlierMonthSchema.nullable(),
  /**
   * Set while the caller has done fewer than MIN_JOBS_FOR_CHARTS jobs in this business, ever: the
   * page shows these and no charts.
   */
  firstJobs: z
    .object({
      jobsToGo: z.int().min(1).max(MIN_JOBS_FOR_CHARTS),
      /** Last closed first. */
      jobs: z.array(ownJobPaySchema).max(MIN_JOBS_FOR_CHARTS - 1),
    })
    .nullable(),
});
export type OwnMonth = z.infer<typeof ownMonthSchema>;

const ownPayQuery = z.object({
  businessId: z.uuid(),
  techId: z.uuid().optional().describe("Only the caller's own id; any other is 404"),
});

const ownPayErrors = [
  {
    status: 403,
    code: "permission_denied",
    when: "The caller may not see their own money (dispatcher: no balance.view_own), checked live",
  },
  {
    status: 404,
    code: "not_found",
    when: "The caller is not in the business, or techId is another person's",
  },
] as const;

export const getOwnMonth = defineRoute({
  id: "getOwnMonth",
  method: "get",
  path: "/v1/insights/own-month",
  tag: "analytics",
  summary:
    "My month of a tech in one business: what they earned by day and job type, against the same days of the month before, with what booked jobs should add. Only the caller's own jobs",
  access: "balance.view_own",
  query: ownPayQuery.extend({ month: monthSchema.optional() }),
  response: { status: 200, schema: ownMonthSchema },
  errors: [
    {
      status: 400,
      code: "validation_failed",
      when: "businessId, month or techId is wrong, or month is after the business's current month (path month)",
    },
    ...ownPayErrors,
  ],
});

/** A calendar day. Years 0000 and 0001 are refused, as in monthSchema. */
const daySchema = z.iso.date().refine((day) => day >= "0002", "year 0002 or later");

export const ownWeekSchema = z.object({
  /** IANA zone of the business; days follow it. */
  timeZone: z.string(),
  /** Monday and Sunday of the week that holds the asked day. */
  from: z.iso.date(),
  to: z.iso.date(),
  /** The week is still running: numbers go up to today. */
  isRunning: z.boolean(),
  /** Last day the numbers count: today in a running week, else `to`. */
  through: z.iso.date(),
  /** Sum of the days. */
  earningsCents: z.int(),
  jobsDone: z.int().min(0),
  /** The same days of the week before; null when the caller did no job in that whole week. */
  before: z
    .object({
      from: z.iso.date(),
      through: z.iso.date(),
      earningsCents: z.int(),
      jobsDone: z.int().min(0),
    })
    .nullable(),
  /** The day with the most earned, by the same rule as in getOwnMonth. */
  bestDay: z.iso.date().nullable(),
  /** Monday to Sunday, always 7; a day with no done job, or after `through`, has no jobs. */
  days: z
    .array(
      z.object({
        day: z.iso.date(),
        /** Sum of its jobs. */
        earningsCents: z.int(),
        /** Last closed first. */
        jobs: z.array(ownJobPaySchema),
      }),
    )
    .length(WEEKDAYS),
});
export type OwnWeek = z.infer<typeof ownWeekSchema>;

export const getOwnWeek = defineRoute({
  id: "getOwnWeek",
  method: "get",
  path: "/v1/insights/own-week",
  tag: "analytics",
  summary:
    "My week of a tech in one business, Monday to Sunday: each day's done jobs and how each one's pay adds up, against the same days of the week before. Only the caller's own jobs",
  access: "balance.view_own",
  query: ownPayQuery.extend({
    day: daySchema.optional().describe("Any day of the week, business time zone; default today"),
  }),
  response: { status: 200, schema: ownWeekSchema },
  errors: [
    {
      status: 400,
      code: "validation_failed",
      when: "businessId, day or techId is wrong, or the week starts after the business's today (path day)",
    },
    ...ownPayErrors,
  ],
});

// Excel export of the filtered job list (F12, B27).
// Spec: agent-os/specs/2026-12-15-0200-history-export

/** Most jobs a queued or compare export holds; more must be narrowed with filters. */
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
      when: "The caller was turned off in the businessId business after the token was issued, or sees every job of a business in the file but lacks export.run there (checked live)",
    },
    { status: 404, code: "not_found", when: "The caller is not in the businessId business" },
    {
      status: 422,
      code: "export_too_large",
      when: "More than EXPORT_INSTANT_MAX_JOBS jobs match; queue it (queueJobsExport) or narrow the filters",
    },
  ],
});

export type JobsExport = z.infer<typeof exportJobs.response.schema>;

// Large job-list exports on the queue (B173): built in the background, saved to the `exports`
// bucket, the requester gets an export_ready notification and reads a short link.
// Spec: agent-os/specs/2026-12-20-1910-large-export-queue

/** Most jobs exportJobs builds in one request; above it the screens queue the export (B304). */
export const EXPORT_INSTANT_MAX_JOBS = 2_000;

/** Exports one person may have building in one business at once. */
export const EXPORT_MAX_BUILDING = 3;

/** Days a saved export can be read (product spec 8: the `exports` bucket keeps 7 days). */
export const EXPORT_KEEP_DAYS = 7;

/** A saved export still building this long after it was queued counts as failed. */
export const EXPORT_GIVE_UP_MINUTES = 60;

/** Seconds a saved export's read link works. */
export const EXPORT_LINK_SECONDS = 300;

export const savedExportStates = ["building", "ready", "failed", "expired"] as const;

export const savedExportSchema = z.object({
  id: z.uuid(),
  businessId: z.uuid(),
  state: z.enum(savedExportStates),
  /** Jobs counted when it was queued. */
  jobs: z.int().min(0),
  createdAt: z.iso.datetime(),
  readyAt: z.iso.datetime().nullable(),
  /** readyAt + EXPORT_KEEP_DAYS; null until ready. */
  expiresAt: z.iso.datetime().nullable(),
});
export type SavedExport = z.infer<typeof savedExportSchema>;

const queueJobsExportBody = checkJobFilters(
  jobFiltersSchema.extend({
    id: z.uuid().describe("Made on the device, so a retry reuses it"),
    businessId: z.uuid().describe("A queued export is for one business"),
  }),
);
export type QueueJobsExportBody = z.infer<typeof queueJobsExportBody>;

// POST, not GET: the filters can hold a phone or a name, which must stay out of URLs and logs.
export const queueJobsExport = defineRoute({
  id: "queueJobsExport",
  method: "post",
  path: "/v1/exports/jobs/queue",
  tag: "analytics",
  summary:
    "Queue an Excel file of the jobs these filters list in one business; you get an export_ready notification when it is saved. For lists above EXPORT_INSTANT_MAX_JOBS. The same id again answers the same",
  access: "export.run",
  body: queueJobsExportBody,
  response: { status: 202, schema: z.object({ export: savedExportSchema }) },
  errors: [
    {
      status: 400,
      code: "validation_failed",
      when: "A filter is wrong, businessId is missing, minAmountCents is above maxAmountCents, or from is not before to",
    },
    { status: 403, code: "permission_denied", when: "The caller lacks export.run (checked live)" },
    { status: 404, code: "not_found", when: "The caller is not in the business" },
    {
      status: 409,
      code: "export_id_taken",
      when: "The id is already used for another body, business or person",
    },
    {
      status: 422,
      code: "export_too_large",
      when: "More than EXPORT_MAX_JOBS jobs match; narrow the filters",
    },
    {
      status: 429,
      code: "too_many_exports",
      when: "The caller already has EXPORT_MAX_BUILDING exports building in the business",
    },
  ],
});

export const getExport = defineRoute({
  id: "getExport",
  method: "get",
  path: "/v1/exports/{exportId}",
  tag: "analytics",
  summary:
    "One of your saved exports and, when it is ready and not expired, a short-lived link to read the file",
  access: "export.run",
  params: z.object({ exportId: z.uuid() }),
  query: z.object({ businessId: z.uuid() }),
  response: {
    status: 200,
    schema: z.object({
      export: savedExportSchema,
      /** Only when state is ready; works EXPORT_LINK_SECONDS. */
      link: z.object({ url: z.url(), expiresAt: z.iso.datetime() }).nullable(),
    }),
  },
  errors: [
    { status: 400, code: "validation_failed", when: "exportId or businessId is wrong" },
    { status: 403, code: "permission_denied", when: "The caller lacks export.run (checked live)" },
    {
      status: 404,
      code: "not_found",
      when: "No such export of yours in the business (only the person who queued it reads it), or Storage refused the link",
    },
    {
      status: 503,
      code: "storage_unavailable",
      when: "Storage could not be reached, or is not set up here (staging, prod). Nothing was signed; retry",
    },
  ],
});

export type ExportWithLink = z.infer<typeof getExport.response.schema>;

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
  /** revenueCents / jobsDone, rounded half up; null with no job done (as getMonthInsights). */
  averageCents: z.int().nullable(),
  /** Only in scope business, else null. */
  businessProfitCents: z.int().nullable(),
  /** Only in scope own, else null. */
  earningsCents: z.int().nullable(),
  // Spec: agent-os/specs/2026-12-27-0930-import-past-jobs (B855)
  importedJobs: z
    .int()
    .min(0)
    .nullable()
    .optional()
    .describe(
      "Jobs of the month that came from an owner's file; only in scope business, else null",
    ),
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
      /** This week's settle-up day and date (B195), the same for owner and tech. */
      settleUp: settleUpDaySchema,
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
      when: "The caller may not see balances (dispatcher: no balance.view_own), or lacks export.run for a settlement not their own (checked live)",
    },
    {
      status: 404,
      code: "not_found",
      when: "No such settlement in the business, or another tech's without seeing every balance",
    },
  ],
});

export type SettlementExport = z.infer<typeof exportSettlement.response.schema>;

// Settle-ups on the phone (F12, B194): past settlements with their jobs. Read-only.
// Spec: agent-os/specs/2026-12-19-0130-phone-settle-ups

/** A settlement as the settle-ups list shows it. */
export const settleUpSchema = settlementSchema.extend({
  /** The tech's name as the business sees it; null when the person was deleted. */
  techName: z.string().nullable(),
  /** Distinct jobs of the settled moves. */
  jobs: z.int().min(0),
  /** When the oldest settled move was written: the settle-up's first day. */
  firstMoveAt: z.iso.datetime(),
});
export type SettleUp = z.infer<typeof settleUpSchema>;

export const listSettleUps = defineRoute({
  id: "listSettleUps",
  method: "get",
  path: "/v1/settle-ups",
  tag: "analytics",
  summary:
    "Closed settlements in one business, newest first, with tech name and job count: every tech's if you see every balance, else only your own. Read-only",
  access: "balance.view_own",
  query: pageQuerySchema.extend({ businessId: z.uuid(), techId: z.uuid().optional() }),
  response: {
    status: 200,
    schema: pageOf(settleUpSchema).extend({
      /** IANA zone of the business; days and months follow it. */
      timeZone: z.string(),
      /** Every tech with a settlement the caller may see, by name: the filter chips. */
      techs: z.array(z.object({ techId: z.uuid(), name: z.string().nullable() })),
    }),
  },
  errors: [
    { status: 400, code: "validation_failed", when: "A field is wrong, or the cursor is broken" },
    {
      status: 403,
      code: "permission_denied",
      when: "The caller may not see balances (dispatcher: no balance.view_own)",
    },
    {
      status: 404,
      code: "not_found",
      when: "The caller is not in the business, or asks for another tech's settle-ups without seeing every balance",
    },
  ],
});

export type SettleUpsPage = z.infer<typeof listSettleUps.response.schema>;

/** One job of a settle-up: its row on the One settle-up screen. */
export const settleUpJobSchema = z.object({
  jobId: z.uuid(),
  number: jobNumberSchema,
  jobType: z.string(),
  /** null: the job has no close (a move of a job not closed, never in V0). */
  closedAt: z.iso.datetime().nullable(),
  paymentMethod: z.enum(paymentMethods).nullable(),
  /** The price before tax; null for a canceled job. */
  amountCents: z.int().nullable(),
  taxCents: listedTax.describe("The tax on top of amountCents; null for a canceled job"),
});
export type SettleUpJob = z.infer<typeof settleUpJobSchema>;

export const getSettleUp = defineRoute({
  id: "getSettleUp",
  method: "get",
  path: "/v1/settle-ups/{settlementId}",
  tag: "analytics",
  summary:
    "One closed settlement with its totals and its jobs, closed date newest first. Your own, or any tech's if you see every balance. Read-only",
  access: "balance.view_own",
  params: z.object({ settlementId: z.uuid() }),
  query: z.object({ businessId: z.uuid() }),
  response: {
    status: 200,
    schema: z.object({
      timeZone: z.string(),
      settleUp: settleUpSchema,
      /** Who closed it, by name; null when no person or the person was deleted. */
      closedByName: z.string().nullable(),
      totals: z.object({
        /** Jobs done (not canceled) among its jobs. */
        jobsClosed: z.int().min(0),
        /** What the customers of its jobs paid, tax too. */
        collectedCents: z.int(),
        /** The tax in collectedCents. */
        taxCents: z.int().min(0).optional(),
        /** Parts the tech paid on its jobs, paid back to them before the split. */
        partsPaidBackCents: z.int(),
        /** The tech's share of its jobs. */
        techShareCents: z.int(),
      }),
      jobs: z.array(settleUpJobSchema),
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

export type SettleUpDetail = z.infer<typeof getSettleUp.response.schema>;

// Tech pay for one month (F5 split, F9, F12, B235): each tech's share from the percent split, as
// the payroll table on web Insights and its Excel file. No hours x rate (Edan, issue #220).
// Spec: agent-os/specs/2026-12-18-1931-web-reports-tech-pay

/** Tech pay of done jobs closed in the month; same rows as getMonthInsights' business profit. */
export const techPayNumbersSchema = z.object({
  jobsDone: z.int().min(0),
  /** Sum of amounts of the done jobs. */
  revenueCents: z.int(),
  /** Parts the tech paid, paid back to them before the split. */
  partsPaidBackCents: z.int(),
  /** The tech's percent share of (amount minus parts): their pay. Can be below 0 (shared loss). */
  shareCents: z.int(),
});
export type TechPayNumbers = z.infer<typeof techPayNumbersSchema>;

export const techPayLineSchema = techPayNumbersSchema.extend({
  techId: z.uuid(),
  /** null: no name to show (a former tech with no name). */
  name: z.string().nullable(),
  jobsDone: z.int().min(1),
});
export type TechPayLine = z.infer<typeof techPayLineSchema>;

export const getTechPay = defineRoute({
  id: "getTechPay",
  method: "get",
  path: "/v1/insights/tech-pay",
  tag: "analytics",
  summary:
    "Each tech's pay for one month of one business: jobs done, revenue, parts paid back and their share from the percent split, with the total",
  access: "analytics.view_all",
  query: z.object({ businessId: z.uuid(), month: monthSchema.optional() }),
  response: {
    status: 200,
    schema: z.object({
      /** IANA zone of the business; months follow it. */
      timeZone: z.string(),
      /** The month asked, or the business's current month. */
      month: monthSchema,
      /** One line per tech with a done job in the month: share most first, then name, then id. */
      techs: z.array(techPayLineSchema),
      /** Sums of the lines (one business, never added across businesses). */
      total: techPayNumbersSchema,
    }),
  },
  errors: [
    { status: 400, code: "validation_failed", when: "businessId or month is wrong" },
    {
      status: 403,
      code: "permission_denied",
      when: "The caller may not see every analytics (no analytics.view_all), checked live",
    },
    { status: 404, code: "not_found", when: "The caller is not in the business" },
  ],
});

export type TechPay = z.infer<typeof getTechPay.response.schema>;

// POST: each export writes an audit row (8.6 "export" is a sensitive action).
export const exportTechPay = defineRoute({
  id: "exportTechPay",
  method: "post",
  path: "/v1/exports/tech-pay",
  tag: "analytics",
  summary:
    "An Excel file of one month's tech pay, the same lines and total getTechPay answers. Needs every analytics too",
  access: "export.run",
  body: z.object({ businessId: z.uuid(), month: monthSchema }),
  response: {
    status: 200,
    schema: z.object({
      /** The .xlsx file, base64. One sheet, Tech pay: the lines, then a Total row. */
      fileBase64: z.base64(),
      mimeType: z.literal(XLSX_MIME_TYPE),
      month: monthSchema,
      /** Tech lines in the file. */
      techs: z.int().min(0),
      total: techPayNumbersSchema,
    }),
  },
  errors: [
    { status: 400, code: "validation_failed", when: "businessId or month is wrong" },
    {
      status: 403,
      code: "permission_denied",
      when: "The caller lacks analytics.view_all or export.run, checked live",
    },
    { status: 404, code: "not_found", when: "The caller is not in the business" },
  ],
});

export type TechPayExport = z.infer<typeof exportTechPay.response.schema>;

// Compare periods export (F12, B239; Edan on issue 262): one file, two months.
// Spec: agent-os/specs/2026-12-18-2130-compare-export
// POST: each export writes an audit row (8.6 "export" is a sensitive action).
export const exportCompare = defineRoute({
  id: "exportCompare",
  method: "post",
  path: "/v1/exports/compare",
  tag: "analytics",
  summary:
    "An Excel file comparing two months of one business: a Summary sheet with both months and the difference, then one sheet of done and canceled jobs per month. Needs every analytics and every job too",
  access: "export.run",
  body: z
    .object({ businessId: z.uuid(), month: monthSchema, with: monthSchema })
    .refine((b) => b.month !== b.with, { path: ["with"], message: "Must be another month" }),
  response: {
    status: 200,
    schema: z.object({
      /** The .xlsx file, base64. Sheets: Summary, then Jobs of `month`, then Jobs of `with`. */
      fileBase64: z.base64(),
      mimeType: z.literal(XLSX_MIME_TYPE),
      month: monthSchema,
      with: monthSchema,
      /** Jobs in both jobs sheets. */
      jobs: z.int().min(0),
      /** One line, this business: the jobs and done amount of both months (as exportJobs). */
      totals: z.array(
        z.object({ businessId: z.uuid(), jobs: z.int().min(0), amountCents: z.int() }),
      ),
    }),
  },
  errors: [
    {
      status: 400,
      code: "validation_failed",
      when: "businessId or a month is wrong, or both months are the same",
    },
    {
      status: 403,
      code: "permission_denied",
      when: "The caller lacks export.run, job.view_all or analytics.view_all (all checked live)",
    },
    { status: 404, code: "not_found", when: "The caller is not in the business" },
    {
      status: 422,
      code: "export_too_large",
      when: "The two months hold more than EXPORT_MAX_JOBS jobs together",
    },
  ],
});

export type CompareExport = z.infer<typeof exportCompare.response.schema>;

// Get started checklist (B329): the owner's first-run steps, each done or not from data.
// Spec: agent-os/specs/2026-12-22-1329-get-started

/** The steps in the order the card shows them. */
export const getStartedStepKeys = [
  "job_types_and_split",
  "invite_tech",
  "create_job",
  "close_job",
  "settle_up",
] as const;
export type GetStartedStepKey = (typeof getStartedStepKeys)[number];

/** The steps about techs: an owner who works alone is not asked for them (B537). */
export const getStartedTechStepKeys = [
  "invite_tech",
  "settle_up",
] as const satisfies readonly GetStartedStepKey[];

export const getStartedSchema = z.object({
  /** In `getStartedStepKeys` order. A done step never goes back. All 5, unless `needed` was asked. */
  steps: z
    .array(z.object({ key: z.enum(getStartedStepKeys), done: z.boolean() }))
    .min(1)
    .max(getStartedStepKeys.length),
  doneCount: z.int().min(0).max(getStartedStepKeys.length),
  allDone: z.boolean(),
  /** The owner pressed Hide (for the whole business, kept). */
  hidden: z.boolean(),
  /** Show the card: not hidden and not all done. The API decides, the screens follow. */
  show: z.boolean(),
});
export type GetStarted = z.infer<typeof getStartedSchema>;

const getStartedErrors = [
  { status: 400, code: "validation_failed", when: "businessId is wrong" },
  {
    status: 403,
    code: "permission_denied",
    when: "The caller lacks business.manage, checked live",
  },
  { status: 404, code: "not_found", when: "The caller is not in the business" },
] as const;

export const getGetStarted = defineRoute({
  id: "getGetStarted",
  method: "get",
  path: "/v1/get-started",
  tag: "analytics",
  summary:
    "The owner's get started checklist: its steps, each done or not from the business's data, and whether the card shows",
  access: "business.manage",
  query: z.object({
    businessId: z.uuid(),
    steps: z
      .literal("needed")
      .optional()
      .describe(
        "B537. needed: without the steps about techs (invite_tech, settle_up) while the owner works alone and never invited one; the counts and show follow. Left out: always all 5, as older apps expect",
      ),
  }),
  response: { status: 200, schema: getStartedSchema },
  errors: [...getStartedErrors],
});

export const hideGetStarted = defineRoute({
  id: "hideGetStarted",
  method: "post",
  path: "/v1/get-started/hide",
  tag: "analytics",
  summary:
    "Hide the get started card for the whole business. Hiding again changes nothing. Answers the checklist",
  access: "business.manage",
  body: z.object({ businessId: z.uuid() }),
  response: { status: 200, schema: getStartedSchema },
  errors: [...getStartedErrors],
});

// Spec: agent-os/specs/2026-12-23-0043-trade-packs (B471, B488)
export const confirmGetStartedSetup = defineRoute({
  id: "confirmGetStartedSetup",
  method: "post",
  path: "/v1/get-started/confirm-setup",
  tag: "analytics",
  summary:
    "Continue in setup: the owner checked the job types and split, so that step is done even with nothing changed. Confirming again changes nothing. Answers the checklist",
  access: "business.manage",
  body: z.object({ businessId: z.uuid() }),
  response: { status: 200, schema: getStartedSchema },
  errors: [...getStartedErrors],
});

export const analyticsRoutes = [
  getMonthInsights,
  getMonthBreakdowns,
  getMonthByArea,
  getOwnerInsights,
  getReturningCustomers,
  listCallAgain,
  getMoneyToActOn,
  getOwnMonth,
  getOwnWeek,
  exportJobs,
  queueJobsExport,
  getExport,
  listHistoryMonths,
  exportSettlement,
  getTechPay,
  exportTechPay,
  exportCompare,
  listSettleUps,
  getSettleUp,
  getGetStarted,
  hideGetStarted,
  confirmGetStartedSetup,
] as const;
