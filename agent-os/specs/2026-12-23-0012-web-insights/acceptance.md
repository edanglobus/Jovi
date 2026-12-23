# Acceptance: web Insights and one tech (B460)

Each line becomes one test with the same words, but the "Real browser" line, checked by hand. "(parent)":
from `../2026-12-22-2030-insights-v4/acceptance.md`; the other lines come from its shape and pictures. The
example is December 22, 2026 of `web-insights.png`. API fields per card: `shape.md`.

## The month

- [ ] Given Insights, then the first card is what the person kept or earned, and only it is tinted (parent)
- [ ] Given December 22, then the header reads "December 1 to 22, next to your months before it"; given all of November, "November 1 to 30, …"
- [ ] Given 11 booked jobs with a price, then the card reads "About $11,755 by December 31, with the 11 jobs already booked"; given 1, "with the 1 job already booked"
- [ ] Given 2 booked jobs with no price, then the card also says they are not counted; given a finished month, then there is no expected line and no booked line in the chart
- [ ] Given no month before, then the chart has no line for it and no number has a line of it
- [ ] Given kept is below 0, then it reads with a minus and nothing breaks
- [ ] Given `kept_share` 5500, then the title reads "You keep $55 of every $100 you charge"; given `nothing_kept`, then it says nothing was kept
- [ ] Given the six months, then each column has kept, techs' pay and parts, and its words say charged and all three
- [ ] Given a running month, then its column is named "Dec so far"
- [ ] Given December 22, then Charged reads "$19,065" with "$16,260 by Nov 22"; given a finished month, the line reads "in" the month before
- [ ] Given Canceled, then its line is the rate of this month and of the month before, both as sent
- [ ] Given an answer whose numbers don't add up, then every number still shows as sent: the web works out none

## The cards

- [ ] Given `most_kept_and_best_per_job` with 28 tenths, then Job types says the first type brings the most and the second keeps "2.8 times more per job"
- [ ] Given job types, techs and areas, then the rows are in the API's order, and the best ones are marked in words too
- [ ] Given a title of `not_enough_jobs` or `no_jobs`, then the card says so and names nobody; given a null title, then only the topic shows
- [ ] Given `most_charged` with one tech for both, then the title names them once; given `one_tech`, then nobody is compared
- [ ] Given the owner taps a tech, then that tech's page opens (parent), on the same month
- [ ] Given jobs closed with no tech, then that row shows and opens nothing
- [ ] Given a removed tech, then the row reads as the web's words for a removed person
- [ ] Given `busiest` Friday 16 to 20, then the title reads "Friday, 4 to 8 PM, is your busiest time" and the note "8 of December's 87 jobs came in those hours"
- [ ] Given `toHour` 24, then it reads 12 AM
- [ ] Given the grid, then the days go Monday to Sunday and the hours from 6 AM, and each block's jobs can be read
- [ ] Given What got away, then it shows the jobs, the quoted money and a row per reason; jobs with no price are named; given 0 jobs, a calm line
- [ ] Given What got away, then there is no "See the jobs" button
- [ ] Given areas or lead sources with a null row, then it is last and reads "No area" or "Not set"
- [ ] Given payments, then the title says what techs collected, the two parts show as sent, and Settle up opens `/money`
- [ ] Given no `balance.view_all`, or Money shows another business, then there is no Settle up
- [ ] Given a month, job type, lead source or payment row, then it opens the same `/jobs` link as before; areas and hours are plain

## One tech

- [ ] Given Dani at 35%, then the header reads "35% share, only jobs for Bright Home"; given no percent, only the second part
- [ ] Given the tech page, then it asks with that `techId` and its titles name the tech
- [ ] Given `charges_more` by $17, then the title reads "Dani charges $17 more for" that job type, and that price is marked; `charges_less` and `same_price` have their own words
- [ ] Given a job type with `isTooFew`, then its row says "Too few to compare"; given no price of others, then "—"
- [ ] Given a team average, then Average job reads "$219 for the team"; given `team` null, then no such line
- [ ] Given Dani's balance of -31000, then the last line reads "Dani owes you $310.00 now" and Settle up opens his step on Money; given 6300, "You owe Dani $63.00 now"; given 0 or no `balance.view_all`, no line
- [ ] Given a tech with no job in the month, then the page still says what they owe, with Settle up; even, then no line
- [ ] Given `team.manage` and a phone, then Call is a `tel:` link to it; else there is no Call
- [ ] Given Export, then the file is asked for that tech's jobs of that month only
- [ ] Given a job type, area, month or payment row on this page, then it is no link
- [ ] Given Back, then Insights opens on the same month
- [ ] Given an id that is no tech of this business, or not an id, then the page says the tech wasn't found, with the way back
- [ ] Given the balance or the phone fails to load, then the page still shows without that line or button

## First jobs

- [ ] Given fewer than 10 jobs ever, then the page shows the jobs and no charts (parent)
- [ ] Given 3 jobs, then it says kept so far, charged, each job with its type, tech and day, and "7 more jobs and this page can compare"
- [ ] Given fewer than 10 jobs ever, then the month picker, Compare months, Export and Technician payroll with its export stay, on the picked month
- [ ] Given `mostKeptJobId` null, then no job is named the most
- [ ] Given no job yet, then it says so and New job opens the shell's drawer; without `job.create` there is no button

## Month, states and layout

- [ ] Given the arrows, then earlier and later change the URL's month; later is off on the current month and earlier on the menu's last
- [ ] Given the month button is pressed, then the menu offers the same 12 months with the shown one marked, works with arrow keys and Escape, and a pick changes the URL as before
- [ ] Given Compare months, then Compare opens with the shown month and the one before
- [ ] Given loading, error, empty, offline, a failed reload or no access, then the page shows what it showed before, in the same words
- [ ] Given a slow answer for another month or tech, then it never shows under the one picked
- [ ] Given a chart, then each value can also be read as text, with a screen reader and without color (parent)
- [ ] Given any insights screen, then no time on job and no pay per hour shows (parent)
- [ ] Real browser at 390, 700, 900 and 1440 px, both pages: no sideways page scroll, no value cut without its whole text in the page

## Shared parts (`packages/ui`)

- [ ] Given `ChartCard` and `StatStrip` without the new props, then their markup is as before, but for colors
- [ ] Given `RunningChart`, `HeatGrid` and `SplitBar`, then `@jovi/ui/web` exports each, with a story next to it, and a value of 0 or none draws nothing broken
- [ ] Given a `StatStrip` item with `bars`, then each one's words are read as a list
- [ ] Given a plain column with a `tip`, then the keyboard reaches it and its numbers show
- [ ] Given a `RankTable` row with `href`, then a press on any of its numbers opens it (real browser, `visual/keys.spec.ts`)
- [ ] Given the chart colors, then they come from tokens, and text on the tint passes the contrast test

## Kept from PR 710

- [ ] Given the tests of Technician payroll, History, Compare and the exports, then they pass unchanged

## Permissions

- [ ] Given no `analytics.view_all`, then both pages show "No access to insights" and ask nothing
- [ ] Given a 403 on a reload, then no held number shows
- [ ] Given no `export.run`, then no export button on both pages (as before)
- [ ] Given the business changes, then no number, tech or export banner of the first shows, and a tech page goes to Insights

## Old lines this replaces

The test writer changes only these, in the tests of This month:

- `2026-12-22-2012-web-money-insights-v4`, Part 2, This month: the strip's five numbers and green or red
  lines, Highlights, the seven cards, the ink bar, and "the breakdowns are loading or failed" (one answer now)
- The same spec's Shared parts: `StatStrip` `lineTone`, `BarList` `avatar` and plain `ColumnChart` bars, which no page
  uses now. `2026-12-15-0555-web-insights` tiles and the `2026-12-15-1050-compare-months` line on them: their rules are
  tested on `difference`
- `2026-12-18-2201-month-drilldown`: the links from technician rows (now the tech's page), weekdays, hours
  and highlights. `/jobs` still reads those URLs

## Out of scope

- **"See the jobs" on What got away** (a parent line for B460). Jobs reads only done jobs from a URL
  (`features/ui/jobs-drill.ts`), and `searchJobs` can't filter by the canceled month or leave out "Made by
  mistake". It needs an API filter and a change in `features/jobs`, which PR 757 is changing: a new row
- Unpaid and Estimates cards (B463), Customers who come back (B465): no empty place is kept for them
- Differences and totals the API doesn't send (`shape.md`, "not sent")
- The phone (B461), a tech's own month (B427), dark mode
- A tech page of a business with fewer than 10 jobs ever: the API sends `firstJobs` only for the whole
  business, so nothing links there, but a typed URL shows the charts
