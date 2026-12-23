# Shape: phone My month, My week and employers compared (B462)

Slice of `../2026-12-22-2030-insights-v4/` (approved by Edan, 2026-12-22): the idea, the rules and his decisions are
there and are not repeated here. The API is `../2026-12-23-0031-tech-pay-days/` (B459). Pictures:
`design/v4/insights/phone-my-month`, `phone-my-week`, `phone-my-month-employers`.

**No API, contract, table or library change.** Every number comes from a route that exists:

| Part                              | From                                                                                                 |
| --------------------------------- | ---------------------------------------------------------------------------------------------------- |
| My month, one ask per employer    | `getOwnMonth`                                                                                        |
| My week                           | `getOwnWeek` with `day`; the arrows ask `from` less or plus 7 days                                   |
| You owe, or the employer owes you | `listBalances`, only the row with the person's own id                                                |
| "Settle up Friday, December 25"   | `settleUp.nextOn` of `listHistoryMonths`, the key `historyMonths` that History and My settle-ups use |
| Employer names                    | `listMyBusinesses`, the key `myBusinesses`                                                           |

## Who sees it

- An **employer** is a business where the person has `balance.view_own` and not `balance.view_all`: the rule of Money's
  own balance cards. It moves from `money/balance.ts` to `@jovi/shared` (`balances.ts`), as insights needs it too
- Look back has **My month** ("What you earned, by day and job type") when there is an employer, and **This month** when
  there is another business. This month skips employers, so nobody gets both for one business
- The API checks again and answers only the caller's own jobs. The app never sends `techId`

## My month (`/my-month`)

1. **Head**: back to Money, "My month", the month between two arrows. Next is off in the running month; back stops 11
   months before it, as today's picker (older months are in History)
2. **Chips**, with 2 or more employers: Compare (open first), then each employer in the API's order
3. **You earned** (the only tinted card): "You earned this month", or "You earned in November"; whole dollars;
   "About $2,438 by December 31, with the 4 jobs you have booked", then "2 more have no price yet"; the line by day
4. **To settle**, running month only, balance not 0: the settle-up date, "You owe $310.00" or "Bright Home owes you
   $63.00". It opens Money, where the lines are. No date read: no date square and no wrong day
5. **Your days**: Sunday to Saturday, darker for more. No job: gray and no amount. $0 or a loss shows its amount. Today
   has a ring. A day up to today opens My week on that week; later days are not buttons
6. **Four numbers**: Jobs done "on 17 days"; Per job; Per day worked; Canceled "of 35 jobs". Per job and per day compare
   with `before`: "$69 by Nov 22" while the month runs, "$69 in Nov" when it is over
7. **What pays you best** and 8. **Month by month**: the API's order and names; the named one is full blue

Titles follow the API's `kind`; with nothing to name, the small topic is the title. **First jobs** (`firstJobs` set): You
earned without the chart, those jobs as in My week with their dates, "7 more jobs and your charts show here"; no 5 to 8.

## Compare

- One answer per employer, side by side. **Never a total of two employers**, also not for a screen reader
- "Bright Home gives you the most work. Apex pays $8 more a job.": each half only when they differ, the second only with
  3 or more jobs at each. The difference is taken from the whole dollars shown, so the words always match the numbers
- **The same job at each**: types with one `key` at every employer, most jobs first. The best pay is marked. Under 3 jobs at
  one: "Too few to compare", no mark. The title is the type with the biggest difference: "Lockout pays $18 more at Apex"
- **To settle** as above, a row per employer. **Month by month**: both on one scale, one color each with a legend
- Three or more: each employer takes its own row in the blue card, each type lists its employers under it, and each
  employer has its own chart

## My week (`/my-week?businessId=&day=`)

"Dec 14 to 20" between arrows; "You earned $790.65"; "12 jobs, $13 less than the week before" (a running week: "than the
same days the week before"; under $1 apart: "about the same as"; no `before`: only the jobs); seven bars; then a card per
day with jobs, the newest first. A line: "$260.00 less $55.00 parts, your 35%" and what it paid. No customer, no
address: the API sends none. Rows open nothing, as in the picture.

## States

- **Loading**: words in place of the cards; head and chips stay. Another month never shows the last one's numbers under
  its own name
- **Empty month**: no job done: "You earned $0", "No finished jobs in November" ("yet" while it runs), no days and no job
  types; the four numbers only with a canceled job. Empty week: the same words, no day cards
- **Refused** (403, 404) is the query's answer, not its error (B505), so no old number comes back: "You can't see your
  numbers here any more". In Compare that employer goes; one left is its own page with no chips
- **Offline or failed**: with nothing read, the words and Try again; with an answer kept, it stays, with a line over it.
  Compare waits for every employer: half a comparison misleads
- **Another person** signs in: keys carry the person's id, and month, chip and week start again
- **Time zone**: days, weeks and "today" are the business's, from the answer, never the phone's. Employers can be in
  different months for a few hours: Compare then shows the earlier one, and a month too new for an employer
  (400, path `month`) asks its current one
- **Large text and 320 wide**: numbers and compare columns stack, big amounts shrink to one line, and the calendar becomes
  a list of the days worked (`useWide`). Nothing scrolls sideways but the chips
- Read again when the screen or the app comes to the front

## Where it lives

- `features/insights`: `my-month.ts`, `my-week.ts`, `compare.ts` (plain: words, sizes, states); hooks `use-own-month`,
  `use-own-week`; `MyMonthScreen`, `MyWeekScreen` and their cards. Routes `my-month.tsx`, `my-week.tsx`
- `packages/ui`, phone door, each with a story and a test, for B461 too. The web's names where the web has one:
  `ChartCard`, `RunningChart`, `BarList`, `ColumnChart`, `StatStrip`, `DateStepper`; new: `MonthGrid`, `CompareTable`,
  `NumberColumns` (the employers in the blue card).
  Drawn with views and the `react-native-svg` that the icons use. `GroupCard` gets `amount?`, strong, at the band's end;
  `ListRow` gets `date?`, the small calendar page
- `useBusinessName` moves from `settle-ups` to `shell` and gives every name; settle-ups uses it from there
- The tech part of today's This month goes: `MyMonth.tsx`, `myMonthLine`, `myMonthBestDays`, `myMonthJobTypes`, their words
- **Bundle**: 5.52 MB on both platforms, 0.07 MB more than before and 0.08 MB under the limit of 5.60 MB

## Our defaults (autopilot, easy to change)

- **No tab bar on these pages**, as Team and the other pages under a tab. The pictures show it
- An owner who also does jobs keeps This month. Their own pay in their own business is not split out (parent spec)
- **"by Nov 22"**, not the picture's "in Nov", while the month runs: `before` is the same days, not the whole month
- **"Lockout pays"**, not "A lockout pays"; "Smart lock install pays", not "installs pay": owners name the types, so the
  app can't add "a" or a plural
- Amounts of $1,000 and more in a day square are "$1.1K", made by our own rule: iPhones have no compact numbers. The
  screen reader gets the full amount
- **Day squares** are 48 high but narrower than 44: seven don't fit in a phone's width. The touch area takes the gaps too,
  and any day of a week opens the same page
- **The best day** is full blue, as the best bars are; the picture shows it as dark as the next ones
- The best month is "your best month so far" while it runs
- With 3 or more employers "$8 more" is against the next best one
- A screen reader hears each chart line in one stop, day by day, not one stop per day
- A name not read yet is "Business 1", as on Money

## Data the design needs and no route gives

None. One thing to know: "of 35 jobs" is done plus canceled, two numbers of the same answer.

## Out of scope

"Your best month yet" with Bax (B544), owner Insights and one tech (B461), web My month (B427), opening a job from My week.
