# Shape: web Insights and one tech (B460)

Web slice of `../2026-12-22-2030-insights-v4` (approved by Edan, 2026-12-22). Pictures:
`design/v4/insights/web-insights.png` (Figma 375:5730) and `web-one-tech.png` (375:6761). Numbers: B458,
`getOwnerInsights` (`GET /v1/insights/owner`), spec `../2026-12-23-0004-owner-insights-api`. No API change.

**Rule**: a card draws what the answer holds. The web picks the words by each title's `kind`, formats values
and scales drawings (a bar's length, the axis). It adds up, subtracts or averages no number it shows.

## Routes

| Page     | URL                                  | Asks                                                          |
| -------- | ------------------------------------ | ------------------------------------------------------------- |
| Insights | `/insights?month=2026-12`            | `getOwnerInsights` (`businessId`, `month`)                    |
| One tech | `/insights/techs/<id>?month=2026-12` | the same with `techId`; `listBalances`, `listMembers` (below) |

Both use the first business with `analytics.view_all`, as today. No month: the business's current one. The
month menu starts at the current month, so a past month also asks once with no month (as today).

## Insights: what each card shows

| Card                           | Shows                                                                                 | From                                         |
| ------------------------------ | ------------------------------------------------------------------------------------- | -------------------------------------------- |
| Header                         | "December 1 to 22, next to your months before it"; month, Compare, Export             | `month`, `throughDay`                        |
| You kept (the only tinted one) | The number, "About $11,755 by December 31, with the 11 jobs already booked"           | `numbers.keptCents`, `expected`              |
| its line                       | Month solid, booked dotted, month before thin gray, Today                             | `keptByDay`, `isRunning`                     |
| Where the money went           | Title, 6 months stacked: kept solid, techs' pay striped, parts gray                   | `whereMoneyWent.title`, `.months`            |
| Four numbers                   | Charged, Jobs done, Average job, Canceled; a line of the month before; 6 small bars   | `numbers`, `before`, `whereMoneyWent.months` |
| Job types                      | Title, jobs, kept with a bar, kept per job, the best one marked                       | `jobTypes`                                   |
| Your techs                     | Title, jobs, average, canceled, kept, charged, best ones marked; a row opens the tech | `techs`                                      |
| When customers need you        | Title, 7 days by 12 blocks, "8 of December's 87 jobs came in those hours"             | `busyHours`, `numbers.jobsDone`              |
| What got away                  | Jobs, quoted money, a row per reason                                                  | `gotAway`                                    |
| What you kept, by area         | Title, jobs, kept per job, kept with a bar                                            | `areas`                                      |
| How they found you             | Title, jobs, charged with a bar                                                       | `leadSources`                                |
| How they paid                  | "Techs collected $8,610 of it", the two parts, a row per method                       | `payments`                                   |
| Technician payroll             | As in PR 710, last on the page                                                        | `getTechPay`, unchanged                      |

## One tech: what differs

| Card                                   | Shows                                                             | From                                       |
| -------------------------------------- | ----------------------------------------------------------------- | ------------------------------------------ |
| Header                                 | Back to Insights, name, "35% share, only jobs for Bright Home"    | `tech`; business name: `listMyBusinesses`  |
| Call                                   | `tel:` link                                                       | `listMembers` phone, with `team.manage`    |
| Average job                            | "$219 for the team"                                               | `nextToTechs.team.averageCents`            |
| The same job, next to your other techs | Title, jobs, their price, the others' price, "Too few to compare" | `nextToTechs.sameJob`                      |
| What you kept, by job type             | Title, rows with bars                                             | `jobTypes` (only `mostKeptId` is said)     |
| What you kept, by area                 | "Dani earns you the most in Austin"                               | `areas`                                    |
| Who the customer paid                  | "$3,105 went to Dani, $4,030 to you", a row per method            | `payments`                                 |
| its last line                          | "Dani owes you $310.00 now", Settle up                            | `listBalances`, that tech's `balanceCents` |

The balance line shows only when Money shows the same business (`balance.view_all`). Settle up is
`moneySettleHref`, which opens the confirm step and sends nothing. Cards with no place in the picture
(techs, busy hours, got away, lead sources, payroll) are not on this page.

## In the picture, but not sent, so left out

- **"+$2,805 vs Nov 22"** is a difference the API doesn't send. The line reads "$16,260 by Nov 22", the form
  the one tech picture uses. Finished month: "$21,935 in November". No green or red then
- **"of 35 jobs"** under a tech's Canceled is a sum. The line is the sent rate, on both pages: "5% of jobs,
  7% by Nov 22"
- **"Techs owe you $416.50 now"** is a total no route sends. The card keeps a plain "Settle up" link to
  `/money`, which shows it
- **See the 5 jobs**: see Out of scope in `acceptance.md`

## Small decisions (easy to change)

- **Payroll stays**, though the picture has none: Edan's row keeps it and its export has no other place
- **Gone with the old look**: Highlights, 6-month revenue, profit by job type, by technician, weekday and hour
  cards. The new titles and cards say the same. `getMonthBreakdowns` is no longer asked by the web
- **Header**: earlier and later arrows around the month button; the button opens the same 12 months menu.
  "Compare months" opens Compare with the month before; the old "vs Nov" and "Compare…" links go
- **Links to jobs stay** where Jobs reads one value (B266): months, job types, lead sources, payment
  methods. Areas, busy hours and every card of one tech stay plain: Jobs can't open exactly those jobs
- **The solid bar** in a list is the row the title names. With no name, every bar is light
- **Names in a sentence** are the row's own name ("Lockout brings the most"): job types are the owner's
  words, so no plural is made. Lead sources and payments use the words the web already has
- **A title of null** leaves the card's topic as its heading. `not_enough_jobs` and `no_jobs` say so in words
- **Hours** start at 6 AM as in the picture. The blocks after midnight are that same calendar day's, early
- **Below zero**: a kept number reads "−$120" and its bar is empty
- **First jobs**: no web picture. The page follows the phone's (`phone-insights-first-jobs.png`) with the web's
  cards: kept so far, the jobs, how many to go, and New job (the shell's drawer, with `job.create`). Only the
  charts go: the month picker, Compare, Export and payroll stay, as the exports have no other place

## Parts (`@jovi/ui/web`), text props only, a story each

| Part           | Change                                                                                |
| -------------- | ------------------------------------------------------------------------------------- |
| `ChartCard`    | `topic?` (small line above the title), `tint?`, `note?` (under a line, at the bottom) |
| `BarList`      | Bar under the row, `top?` picks the solid one                                         |
| `ColumnChart`  | `parts` per column (solid, striped, gray), `scale` labels, words on hover and focus   |
| `StatStrip`    | `bars?` per item, each with words; without it nothing changes for Today and Money     |
| `RunningChart` | New: the three lines of the kept card                                                 |
| `HeatGrid`     | New: days by hours, six shades                                                        |
| `SplitBar`     | New: parts of one amount in a bar. B463 uses it too                                   |

- Colors are new tokens in `packages/tokens` (kept `#5086EE`, a light one, the card tint `#E4EDFF`, parts
  gray), named by use. The ink bars and the "never blue" line in `packages/ui/AGENTS.md` go
- History and Compare keep their look
- `Drawer` belongs to PR 757 and is not touched

## Web files

`features/insights`: `owner.ts` (words and rows, pure), `hooks/use-owner-insights.ts` (both pages),
`pages/insights-page.tsx`, `pages/tech-page.tsx`, one file per card in `components/`. A route file
`src/routes/insights-tech.tsx` and its line in `src/router.ts`. Parts only the old look used are deleted.
