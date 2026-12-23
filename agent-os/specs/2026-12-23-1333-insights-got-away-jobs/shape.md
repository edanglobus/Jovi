# Shape: see the jobs behind What got away (B523)

The approved design (`design/v4/insights/web-insights.png`) has "See the 5 jobs" at the bottom of
What got away. The jobs list can now ask for those jobs (B497, spec
`2026-12-23-1230-filter-cancel-reason`), so this adds the link. Product spec F9: "tap any number to
open the filtered job list". Web only: no API, contract or database change.

## The same jobs as the card

The card counts jobs canceled in the month (business time), without "Made by mistake".

| Part       | Value                                                                             |
| ---------- | --------------------------------------------------------------------------------- |
| URL        | `/jobs?month=2026-12&gotAway=true`, one more value of the B266 drill              |
| Reasons    | `cancelKinds`: the shared list without `made_by_mistake`, so a new reason joins   |
| Month      | `canceledFrom`, `canceledTo`: `monthBounds` in the business zone, the whole month |
| Never sent | `doneFrom`, `doneTo` (they match done jobs only), `from`, `to` (the start time)   |

B497 already tests on a real database that this ask counts the same jobs as `gotAway.jobs`. Here the
tests check that the web sends exactly that ask.

## Where

- `features/ui/jobs-drill.ts`: the `gotAway` value (URL and chip name). `drill.ts` alone is not
  enough: the URL shape lives here
- `features/jobs/drill.ts`: the search body
- `features/insights`: `gotAwayCard` in `owner.ts` gives the link, `BusinessCards.tsx` shows it
- `i18n/en.ts`: one new key, `insights.seeJobs`: "See the job" / "See the {count} jobs"

## Autopilot defaults (Edan can change)

- The chip on the jobs page reads "What got away · December 2026", from words we have
- The button is a small secondary `ButtonLink` in `ChartCard`'s `noteAction`. In the narrow card it
  wraps under the note, at the end side; the design has it at the start side. No `@jovi/ui` change
