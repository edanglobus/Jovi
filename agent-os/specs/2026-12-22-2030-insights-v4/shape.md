# Shape: better insights for owners and techs

Asked by Edan on 2026-12-22: better analytics for techs and businesses, as part of the v4 UI shift,
designed by a person and not "generic AI", with five dashboard pictures as references.

**Status: waits for Edan's yes on the screens.** Figma page "08 New look · v4", section 369:5764.
After his yes: export to `design/v4/insights/`, mark the section approved, set the rows `ready`.

| Screen                       | Figma    | Row  |
| ---------------------------- | -------- | ---- |
| Web Insights, owner          | 370:5730 | B460 |
| Phone Insights, owner        | 370:6991 | B461 |
| Phone one tech, owner        | 370:7515 | B461 |
| Phone Insights, first jobs   | 370:7724 | B461 |
| Phone My month, tech         | 370:7851 | B462 |
| Phone My week, tech          | 370:8198 | B462 |
| Web My month, tech           | 370:6589 | B427 |

## The idea

1. **One blue card per page** holds the number the person came for: what the owner kept, what the tech
   earned. It is the only filled card. This changes the Ledger rule "blue only for links": in Insights,
   blue also means "yours"
2. **Solid is yours, striped passes on, gray is parts.** The same three fills on every chart
3. **Card titles say the answer** ("You keep $55 of every $100 that comes in"), the small line above
   says the topic. The API picks the sentence by fixed rules and sends its kind and values; the words live
   in i18n. No AI text
4. **Fair comparisons.** A month still running is compared with the same day of the month before, never
   with the whole month. Something with fewer than 3 jobs is shown but never named the best
5. **Under 10 jobs ever**, no charts: the number, the jobs, and what comes next
6. A tech sees only their own numbers. "Next to your other techs" is on the owner's page only

## Numbers

| Number                                                       | Today                                              |
| ------------------------------------------------------------ | -------------------------------------------------- |
| Came in, kept, jobs done, average, per month                 | Yes: `listHistoryMonths`, `getMonthInsights`       |
| Kept per job type and per job                                | Yes: `getMonthBreakdowns`                          |
| Areas, lead source, payment, collected by techs              | Yes: `getMonthByArea`, `getMonthBreakdowns`        |
| A tech's earnings per month and job type                     | Yes: scope `own`                                   |
| Running total by day, and the same day last month            | New, B458                                          |
| Techs' pay and parts per month (the stacked columns)         | New, B458                                          |
| Kept, canceled per tech; one tech's months and job types     | New, B458                                          |
| Busiest hours: weekday and hour together, last 3 months      | New, B458 (today weekday and hour are apart)       |
| Canceled jobs by reason, with the quoted price               | New, B458                                          |
| A tech's pay by day and by week, jobs per type               | New, B459                                          |
| Time on jobs and pay per hour: from Arrived to closed        | New, B459                                          |

- Time on jobs counts only jobs with an Arrived tap. When fewer than half of the month's jobs have one,
  the hour numbers are hidden
- Canceled "Made by mistake" is not lost money: left out of "What got away"
- A canceled job with no quoted price counts as a job and adds no money

## Out of scope

Vehicle costs and other expenses (Jovi doesn't record them yet, so "kept" is before them), dark mode,
AI text, a goal (Edan dropped it, #199), drive time.
