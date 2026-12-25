# Shape: phone Insights, unpaid money and estimates (B593)

Phone slice of `../2026-12-22-2030-insights-v4` (approved by Edan, 2026-12-22): "numbers you can act on come right after
the main ones". Rules, labels and the API: `../2026-12-24-0530-insights-to-act-on` (#886). Picture:
`design/v4/insights/phone-insights.png`, the card under the four numbers. No API, table or permission change.

## What shows

One card with two rows, under the four numbers and above Where the money went. As the picture, so not the web's bars.

| Row       | When              | Title                                                          | Line                                  |
| --------- | ----------------- | -------------------------------------------------------------- | ------------------------------------- |
| Unpaid    | some over 30 days | "$1,240 unpaid"                                                | "$420 for over a month"               |
|           | none over 30 days | "$820 unpaid"                                                  | none                                  |
|           | `nothing_unpaid`  | "Nobody owes you money"                                        | none                                  |
| Estimates | some wait         | "2 estimates waiting"                                          | "$860, 6 of your last 10 became jobs" |
|           | none wait         | "6 of your last 10 became jobs"                                | none                                  |
|           | one sent estimate | "Your one estimate is waiting", "became a job", "was declined" | its money when it waits, else none    |
|           | `no_estimates`    | "No estimates sent yet"                                        | none                                  |

The API decides every number: "$860" is the `waiting` result's `totalCents`. Money in whole dollars, as the rest of the page.

- **An earlier month**: these are today's numbers, so the card gets the band "Today" (`GroupCard` `title`)
- **Loading**: one row with "Loading your numbers…", so the card keeps its place
- **Failed with nothing read**: one row "Unpaid money and estimates couldn't load" with Try again. The rest of Insights stays
- **Failed after an answer**: the rows stay, and the card's `note` is My month's line for old numbers (`staleLine`)
- **403 or 404**: no card
- **Fewer than 10 jobs ever**, one tech's page and the four parts: no card, not asked. A month with no job still has the card

## Code

- `features/insights/money-to-act-on.ts` (new): `moneyToActOnOptions` (the read) and `moneyToActOnCard({ read, earlier })`
  (what shows, null: no card). Not in `insights.ts`, which is 589 lines
- The read: `getMoneyToActOn`, key `[...ownPayKey(userId), "toActOn", businessId]`, with `ownPayLife` and `refusedOf`. So
  opening the page, coming to the front and Try again read it with the rest. The month is not in the key: the arrows ask nothing of another month
- On only while the page shows a month (`body.kind === "month"`); `earlier` is `isRunning` false
- `useInsights` returns the card, `OwnerCards` draws it with `GroupCard` and `ListRow`. No new part in `@jovi/ui`
- **Words both apps say move** from the web's `en.ts` to `insightTexts` in `@jovi/shared`, same keys: `nothingUnpaid`,
  `becameJobs`, `oneEstimate.*`, `noEstimates`, `toActOnError`. "Today" is there already. The web's tests pass unchanged
- Only on the phone, in its `en.ts`: "{amount} unpaid", "{amount} for over a month", "{count} estimates waiting", "{amount}, {words}"

## App size

Limit 5,600,000 per platform, not raised. Measured on 2026-12-25 on `999f92e1` with CI's flags
(`expo export --clear --platform ios --platform android --source-maps`) and `measure` of `scripts/phone-bundle.mjs`
(the bundle and its pictures):

|                                   | iOS       | Android   | Left (Android) |
| --------------------------------- | --------- | --------- | -------------- |
| Base                              | 5,589,424 | 5,593,146 | **6,854**      |
| Trial of this item, thrown away   | 5,593,112 | 5,596,814 | 3,186          |
| Base without `contract/openapi`   | 5,585,016 | 5,588,814 | 11,186         |
| Both (added up, measure at build) | 5,588,700 | 5,592,500 | about 7,500    |

**At the build** #929 (B624) had merged the same cut and left the docs texts out too. So this PR has no cut of its own, only its test,
and is over "our line": base `7c23d0a2` 5,538,404 (iOS) and 5,542,114 (Android), with this PR 5,542,124 and 5,545,810, so
3.7 KB more, 54 KB under the limit. On the old base with our own cut it was 516 and 640 bytes smaller.
The loading row and the band stay: they were to go only to save room, and there is room now.

The base was about 22 KB under before; #920 and others used the rest. The item costs 3.7 KB and fits alone, but too tightly
with other phone PRs open. So the same PR makes its own room:

- **`packages/shared/src/contract/openapi.ts` stays out of the phone**: it writes `openapi.yaml`, which only the API does. One
  line in `apps/mobile/metro.config.js`, as B575 did for zod's unused parts: `./contract/openapi` asked from `shared/src/index.ts` is empty. Saves 4.3 KB
- **Our line: the app ends no bigger than its base on both platforms.** Over it, first cut the loading row, then the "Today" band.
  Never a test, a refusal or a failed state

The contract's `summary` and `when` texts, found here too, are out of the phone since #929.

## Our defaults (autopilot, easy to change)

- **Rows, not the web's cards**: the picture has rows. Ages, squares, and approved and declined money stay on the web
- **The rows open nothing and have no arrow**, though the picture has one: no phone page shows these jobs yet.
  B592 and B589 bring the filtered Jobs tab and then the taps. Same rule as #886: no dead links
- The words name today's state, so no row for "0 unpaid" or "0 waiting"

## Out of scope

Taps to Jobs (B592, B589), "6 customers to call again" (the picture's third row, B465's phone half), Share, Mark paid.
