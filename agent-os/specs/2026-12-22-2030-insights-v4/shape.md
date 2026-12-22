# Shape: better insights for owners and techs

Asked by Edan on 2026-12-22: better analytics for techs and businesses, as part of the v4 UI shift,
designed by a person and not "generic AI", with five dashboard pictures as references. The same evening:
no time on job, "more advanced analytics", "analytic per tech per employer", "on returned customers", "an
analytic service that will be encapsulated", "go with the system standards".

**Status: round 2, waits for Edan's yes on the screens.** Figma page "08 New look · v4", section 369:5764.
After the yes: export to `design/v4/insights/`, mark the section approved, set the rows `ready`.

| Screen                             | Figma     | Row  |
| ---------------------------------- | --------- | ---- |
| Web Insights, owner                | 375:5730  | B460 |
| Web one tech, owner                | 375:6761  | B460 |
| Web Customers who come back        | 375:7339  | B465 |
| Phone Insights, owner              | 375:7864  | B461 |
| Phone one tech, owner              | 375:8414  | B461 |
| Phone Customers who come back      | 375:8623  | B465 |
| Phone Call again                   | 375:8998  | B465 |
| Phone Insights, first jobs         | 375:9125  | B461 |
| Phone My month, tech               | 375:9943  | B462 |
| Phone My week, tech                | 375:10318 | B462 |
| Phone My month, employers compared | 375:10546 | B462 |
| Web My month, tech                 | 375:9252  | B427 |
| Web My month, employers compared   | 375:9680  | B427 |

## The idea

1. **One soft blue card per page** holds the number the person came for: what the owner kept, what the tech
   earned. It is the only tinted card (`#E4EDFF`, charts `#5086EE`)
2. **Solid is yours, striped passes on, gray is parts.** The same three fills on every chart
3. **Card titles say the answer** ("You keep $55 of every $100 you charge"), the small line above says the
   topic. The API picks the sentence by fixed rules and sends its kind and values; the words live in i18n.
   No AI text
4. **Fair comparisons.** A month still running is compared with the same day of the month before. Something
   with fewer than 3 jobs is shown but never named the best
5. **Numbers you can act on** come right after the main ones: unpaid money, estimates waiting, customers to
   call again. Each has one button to the list it counts
6. **Under 10 jobs ever**, no charts: the number, the jobs, and what comes next

## Per tech, per employer

- An owner opens a tech from Insights: their months, job types, areas, who the customer paid, and the same
  job type next to the other techs. Only jobs of that business. It never says a tech works elsewhere
- A tech with 2 or more employers gets Compare first, then one page per employer. With one employer there
  are no chips. A tech never sees another tech's numbers
- **Money is never added across businesses** (`standards/database/rls.md`): Compare puts the employers side
  by side and shows no total. The API answers one business at a time; the screen asks once per employer

## Customers who come back

- Came back: the customer had a finished job in the same business before this one (`customers` id)
- Come back rate: first jobs at least 2 months old, and who had another job within 2 months
- Call again: 2 or more finished jobs, none in the last 3 months, nothing booked. A booked job takes the
  customer off the list. Needs `analytics.view_all` and `customer.view`. Erased customers are never in it

## Numbers

| Number                                                   | Today                                        |
| -------------------------------------------------------- | -------------------------------------------- |
| Charged, kept, jobs done, average, per month             | Yes: `listHistoryMonths`, `getMonthInsights` |
| Kept per job type and per job                            | Yes: `getMonthBreakdowns`                    |
| Lead source, payment, collected by techs                 | Yes: `getMonthBreakdowns`                    |
| Charged per area                                         | Yes: `getMonthByArea`                        |
| Kept per area                                            | New, B458                                    |
| Running total by day, same day last month, pay and parts | New, B458                                    |
| All of it for one tech, next to the other techs          | New, B458                                    |
| Busiest hours, canceled by reason with the quoted price  | New, B458                                    |
| Expected by the end of the month, from booked jobs       | New, B458 (quoted price, less the usual pay) |
| A tech's pay by day and by week, jobs per type           | New, B459                                    |
| Unpaid by age, estimates that became jobs                | New, B463 (screens link to B334, B336, B373) |
| Customers who come back, call again                      | New, B464                                    |

- Expected counts only booked jobs with a quoted price, and says how many jobs that is. Parts are not
  known yet, so they are not taken off
- Canceled "Made by mistake" is not lost money: left out of "What got away"
- A canceled job with no quoted price counts as a job and adds no money

## The analytics service

It exists as the `analytics` module, closed behind `createAnalyticsModule` in its `index.ts` (ADR 0007). These
rows keep it the only place that works out a number:

- **One view**: every read takes `{ businessId, month, techId? }`. The caller's live actions decide the scope:
  the business, one tech, or their own. Owner, one tech and one employer are the same code
- **Rules in `domain/`** (new in this module), pure and tested without a database: same-day comparison, who may be named
  best, when charts show, which sentence a card says, came back, call again
- **Other modules' data only through database doors**, never their tables. Jobs: `jobs.closed_in`,
  `jobs.closed_rows_in`, and new ones for booked jobs and estimates. Documents: unpaid invoices. Customers:
  names for call again. Each row that adds a door adds it to `product/architecture.md`
- **Contract** in `packages/shared/src/contract/analytics.ts`, routes under `/v1/insights/`. Web and phone draw
  the answer and work out no totals
- Heavy months read the summary (`analytics.monthly_stats`, B177), not every job

## Web parts already built

PR 710 (B440, draft) has `ChartCard`, `BarList` and `ColumnChart` in `@jovi/ui/web`, with stories and about 60
tests. B460 starts from that branch: it keeps the three parts and the tests of This month, payroll, History and
Compare, and replaces the look of This month. PR 710 is closed when B460's PR opens.

## Time on job is gone

Edan, 2026-12-22. Not in these screens. In the app one place showed it, the running minutes on "In
progress" rows of the phone's Today board: removed with this spec. Kept: planned job length, appointment
times, "late", how long a job has waited for a tech, and the status history. No stored data is deleted.

## Out of scope

Vehicle costs and other expenses (Jovi doesn't record them yet, so "kept" is before them; a later idea),
dark mode, AI text, a goal (Edan dropped it, #199), drive time.
