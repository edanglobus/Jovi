# Shape: Tech "My month" on Monthly insights (B144)

## Scope

F9, tech side. A tech who opens Money > This month sees the approved Earnings / My month design
(`design/mobile/earnings/earnings-my-month-default.png`) instead of the owner tiles: the month
picker, "You earned" with "vs last month, jobs, average", Best days and Earnings by job type.
Only their own jobs count. The owner screen (scope `business`) does not change. Answers issue
#134: the tech design now exists, so the "same tiles, My earnings" default (B26) is replaced.

## Today (B26)

- `GET /v1/insights/month` already answers scope `own` for anyone without `analytics.view_all`,
  with `earningsCents` (tech share minus parts the tech paid), `jobsDone`, `averageCents`
  (revenue / jobs, not earnings) for this month and the month before
- The app shows the owner tiles with "My earnings" in place of "Business profit"
- Missing for the design: average earnings per job, earnings by weekday, earnings by job type

## Route change (contract first, same route)

| Method | Path                 | Access      | Errors                                            |
| ------ | -------------------- | ----------- | ------------------------------------------------- |
| GET    | `/v1/insights/month` | `signed_in` | 400 `validation_failed`, 404 `not_found` (member) |

Add one field to the answer of `getMonthInsights` (`packages/shared/src/contract/analytics.ts`).
It is written in the build commit, together with the repo that fills it (the repo's parse would
fail typecheck without it):

```ts
export const myMonthSchema = z.object({
  /** earningsCents / jobsDone of this month, cents, half up; null with no job done. */
  averageEarningsCents: z.int().nullable(),
  /** Earnings per weekday of closed_at in the business time zone, Monday first, 7 items. */
  bestDays: z.array(z.int()).length(7),
  /** Earnings per job type of done jobs, most first, then name; no row for 0 jobs. */
  byJobType: z.array(z.object({ jobTypeId: z.uuid(), name: z.string(), earningsCents: z.int() })),
});
// in the response object:
/** Only in scope own, for `month` (not the month before); null in scope business. */
myMonth: myMonthSchema.nullable(),
```

No new route, no new error code, no new permission key. `routes.ts` does not change.

## Database (new migration, no table change)

- A new jobs door next to `jobs.closed_in` (granted to no one, read only by analytics definer
  functions): done jobs of one tech in a range with `closed_at`, `job_type_id`, job type name
  (`jobs.job_types`) and earnings (tech share minus parts the tech paid). Same filters as
  `closed_in` (deleted jobs out). `jobs.closed_in` and table `jobs.jobs` stay as they are
- `create or replace analytics.month_numbers`: same checks, adds `my_month` (scope own only)
  built from the door; weekday = `isodow` of `closed_at at time zone` the business zone
- A job type renamed later shows its current name (jobs keep `job_type_id`)

## App (`apps/mobile/src/features/insights`)

- Scope `own` renders a `MyMonth` view; scope `business` keeps today's tiles. The API says the
  scope; the app never checks a role
- Hero: "You earned" + earnings in whole dollars; line "↑ 8% vs October · 41 jobs · $96 average"
- **% vs last month**: (this - last) / last earnings, whole percent, half up, computed in
  `insights.ts` from the two integers (same place the owner tile changes are computed). Last
  month 0 or null: the % part is left out. Green up, red down, "Same as October" at 0
- Best days: 7 bars M T W T F S S, the highest bar in the accent colour with "<Day> paid the
  most"; a tie picks the earliest day; all 0: no highlight and no subtitle
- Earnings by job type: one row per type, bar length relative to the top type
- States: loading, error, offline, gone and empty reuse the B26 This month states and copy
  (`states-earnings` holds only settle-ups states). Empty: "No closed jobs in this period"
- Text through `t()`, values from `@jovi/ui` tokens; bars are small feature components (Views,
  no chart library)

## Decisions (autopilot, small and reversible)

- Design "$96 average" is about earnings per job ($3,960 / 41 = $96.59), not revenue per job, so a new `averageEarningsCents`;
  `averageCents` keeps meaning revenue per job for the owner
- Breakdowns only for the asked month; the month before only gives "vs last month"
- Header stays "Monthly Insights / This month" from B26 navigation; the design's top row is the
  month pill (existing picker)

## Out of scope

- Goal ring, "Set goal" and "About N more jobs" (needs a stored personal goal: new table and
  route; follow-up row B156 (personal monthly goal))
- "Balance with <business>" card: the balance is on the Money tab right above the link
  (`features/money`, outside Touches), as decided in B26
- "By business" card (only with more than one business; the screen shows one business until
  B41, ADR 0010)
- "Ask about your month" bar (V1, LLM)
- Earnings / My settle-ups history and its states (`states-earnings`): ledger item
- Owner insights changes, `monthly_stats` table

## Touches

`apps/mobile/src/features/insights`, `apps/api/src/modules/analytics`,
`packages/shared/src/contract/analytics.ts`, new migration in `supabase/migrations` (function
`analytics.month_numbers`, new jobs door function; reads `jobs.jobs`, `jobs.job_parts`,
`jobs.job_types`, no table change), `apps/mobile/src/i18n/en.ts` (insights keys)
