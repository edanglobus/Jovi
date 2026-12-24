# Shape: phone Insights, one tech, first jobs (B461)

Phone slice of `../2026-12-22-2030-insights-v4` (approved by Edan, 2026-12-22). Pictures: `design/v4/insights/`
`phone-insights.png` (Figma 375:7864), `phone-one-tech.png` (375:8414), `phone-insights-first-jobs.png` (375:9125);
no job yet: `design/v4/empty-states/phone-insights.png`. Numbers: `getOwnerInsights` (B458). No API or table change.

**Rule, as on the web (B460)**: the API decides numbers, order and titles. The app picks words by a title's `kind`,
formats values and sizes drawings. It adds up, subtracts and averages no number it shows.

## Routes (`apps/mobile/src/app/insights/`)

| Page     | Route                             | Asks                                                                 |
| -------- | --------------------------------- | -------------------------------------------------------------------- |
| Insights | `/insights` (as today)            | `getOwnerInsights` (`businessId`, `month`)                           |
| One tech | `/insights/techs/[techId]?month=` | the same with `techId`; `listMembers` for Call                       |
| One part | `/insights/parts/[part]?month=`   | the same key as Insights: `got-away`, `areas`, `sources`, `payments` |

The business: the first by id with `analytics.view_all`, as on the web. No month: the business's current one. No tab
bar on these pages, as My month (B462).

## Insights: what each card shows

| Card                    | Shows                                                                                           | From                                          |
| ----------------------- | ----------------------------------------------------------------------------------------------- | --------------------------------------------- |
| Header                  | "‹ Money", "Insights", the month between two arrows                                             | `month`, `isRunning`                          |
| You kept (only tint)    | The number, "About $11,755 by December 31, with the 11 jobs already booked", three lines, Today | `numbers`, `expected`, `keptByDay`            |
| Four numbers            | Charged, Jobs done, Average job, Canceled, each with a line                                     | `numbers`, `before`                           |
| Where the money went    | Title, six stacked columns (kept solid, techs' pay striped, parts gray), the three names        | `whereMoneyWent`                              |
| Job types               | Title; name, kept, bar, "34 jobs", "$98 per job", the best one blue                             | `jobTypes`                                    |
| Your techs              | Title; avatar, name, "32 jobs, $223 average", kept; a row opens the tech on the same month      | `techs`                                       |
| When customers need you | Title, days across and two-hour blocks down, "Quiet … Busy"                                     | `busyHours`                                   |
| Four rows               | What got away, Areas, How they found you, How they paid: the web card's title as the line       | `gotAway`, `areas`, `leadSources`, `payments` |

Each of the four rows opens its page: the topic, the month, the title and a row per reason, area, source or method, as
the web's card. How they paid also shows what was paid to you and to your techs.

## One tech

| Card                      | Shows                                                                                       | From                      |
| ------------------------- | ------------------------------------------------------------------------------------------- | ------------------------- |
| Header                    | "‹ Insights", avatar, name, "December, 35% share", Call with `team.manage` and a phone      | `tech`, `listMembers`     |
| You kept from Dani's jobs | The number, "32 jobs, $7,135 charged, $2,179 to Dani"; no chart, as in the picture          | `numbers`                 |
| Next to your other techs  | "More jobs than the team average, and a bigger bill"; three bars with a mark at the average | `nextToTechs.team`        |
| What you kept, by month   | "November was the best month with Dani", six columns, only the best one blue                | `whereMoneyWent`          |
| Job types                 | "Mostly Lockout and Car key"; name with its jobs, kept, bar                                 | `jobTypes`, `mostDoneIds` |

`team` null: no such card. `bestMonth` null: the topic is the title and every column is gray. `mostDoneIds` empty: no card.

## Fewer than 10 jobs ever

Kept so far, the jobs, "7 more jobs and this page can compare" with one piece per job, the web's words, then **New job**
(`job.create`; opens `/new-job`). No month arrows and no charts. With no job yet: "$0", "Your line starts with the first
closed job." over a dotted outline, "10 closed jobs and this page can compare", New job, and the outline of Job types.

A month with nothing done or canceled in a business that has 10 or more: "$0", "No finished jobs in October", its chart
and Where the money went. The other cards don't show.

## Moved down, not copied

`apps/web/src/features/insights/owner.ts` holds rules and words both apps now need. They move to
`packages/shared/src/insights/`, behind `@jovi/shared`:

- `texts.ts`: `insightTexts`, the `insights.*` words both say. Both `en.ts` spread it, as `statusTexts` (B481)
- `owner-insights.ts`: `ownerInsightWords({ t, money, personName, … })`, which picks titles, lines, rows and sizes. Each app
  gives its own translator, money and names (lead source, method, cancel reason), and maps the rows to its parts and links
- The web keeps what only it shows: links, `RankTable` rows, hover tips, the dollar scale (compact numbers don't exist on
  a phone), the same job card. **Metro ships all of `@jovi/shared`**, so nothing web-only may move there
- `earnedChart` of My month and the web's kept chart become one function. A loss takes the line below 0, as in My month;
  on the web that line was flat at 0. Nothing else changes on the web: **its tests pass unchanged**

On the phone the reads use what My month has: `askOwn`, `Refused`, `failedBody`, `staleLine`, `useReadAgain`, `OwnPayPage`.
Keys start with `ownPayKey(userId)`, so a refusal, another person or coming back works the same.

## Files

- `features/insights`: `insights.ts` (new content: the asks, the page's state and which cards show, the Look back row),
  `hooks/use-owner-month.ts`, `InsightsScreen`, `TechScreen`, `InsightsPartScreen`, `components/OwnerCards.tsx`,
  `TechCards.tsx`, `FirstJobs.tsx`. Look back's row is "Insights"
- **Deleted**: the old `InsightsScreen` and tiles, `use-month-insights.ts`, `insightTiles`, the old state and their words.
  **Not deleted**: `MonthCards`, `CompareCards`, `OwnPayPage`, `use-read-again`: they draw B462's My month
- `packages/ui`, phone door, each with a story and a test:

| Part           | Change                                                                                                      |
| -------------- | ----------------------------------------------------------------------------------------------------------- |
| `BarList`      | `count?` `{text, words}` beside the name, `lineEnd?` `{text, isBest?}`, `mark?` 0 to 1; `top` takes ids too |
| `ColumnChart`  | `isStacked?`, tone `striped` (drawn with `react-native-svg`, already in the app)                            |
| `ProgressBar`  | `steps?`, as the web                                                                                        |
| `HeatGrid`     | New: the web's name, days across, hours down; `HeatLegend`                                                  |
| `OutlineChart` | New: the web's name, `look` bars or line                                                                    |

## App size

Limit 5,600,000 bytes, not raised. Measured on 2026-12-24 (`expo export --clear --source-maps`): **iOS 5,541,733, Android
5,545,679**, so 54,321 bytes are left. B462 took about 70,000 with nine new parts, so this must be smaller. Our own line is
**5,590,000 on both**, to leave room for the next one. Measure after tasks 3, 5 and 7. Over it, cut in this order: the job
types outline, the `count?` and `lineEnd?` props (one line under the bar instead), one page for all four parts. Never a test,
a state or a permission line. No new library. **Built: iOS 5,584,753, Android 5,588,543.**

## Our defaults (autopilot, easy to change)

- **"$16,260 by Nov 22"**, not the picture's "+$2,805": the API sends no difference, and the web says it this way
- **The web's sentences** where the picture is shorter ("Dani brought in the most. Carlos has the biggest average job."),
  and "Mostly Lockout and Car key": owners name the types, so no plural or "a" is made
- **New job**, not "Add a job": the app's own words for it. With no job yet it shows too, as on the web
- **Only people with `analytics.view_all`** have Insights. Others in no employer's list (a dispatcher) had a This month
  with only their own jobs; that row goes, History stays
- The arrows go 11 months back, as the old picker and the web's menu
- A screen reader hears the grid in one stop per two hours, each with its days

- **The best job type per job** says "best" after its number, so it isn't told by blue alone
- **One tech's header**: the app's avatar (40, not 56) and Call as the app's button with its word, not a round icon. With a
  long name, a 320 wide phone or large text, Call goes under the name
- **The expected line and "not counted"** are two sentences: "About $11,755 by December 31. 2 booked jobs have no price yet, …"
  The web shares this line, so it now has the ". " between them too (before, only a space)
- Two parts of the web's card (the small six-month bars by the four numbers, "8 of December's 87 jobs") stay on the web

## In the picture, but left out

- **Unpaid and estimates** (B463), **customers to call again** (B465): no row until they work
- **The share button**: see Out of scope in `acceptance.md`
- "8 of December's 87 jobs came in those hours": the web's note, not in the phone's picture
