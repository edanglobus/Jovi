# Acceptance: see the jobs behind What got away (B523)

Each line becomes one test with the same words. Sources: product spec F9 and F10, design
`design/v4/insights/web-insights.png`.

## Card (`features/insights/owner-insights.dom.test.tsx`)

- [ ] Given 5 jobs got away in December 2026, when Insights shows, then the card has a link "See the 5 jobs" to `/jobs?month=2026-12&gotAway=true`
- [ ] Given 1 job got away, when Insights shows, then the link reads "See the job"
- [ ] Given a past month is picked, when Insights shows, then the link holds that month
- [ ] Given no job got away, when Insights shows, then the card has no link

## URL (`features/ui/jobs-drill.test.ts`)

- [ ] Given a got away drill, when its link is made and read back, then it is the same drill
- [ ] Given `gotAway` with any value but true, or next to another value, when the URL is read, then there is no drill

## Jobs list (`features/jobs/drill.test.ts`)

- [ ] Given a got away drill, when the search body is made, then `cancelKinds` has every reason but `made_by_mistake`
- [ ] Given a got away drill for November 2026 in America/Chicago, when the search body is made, then `canceledFrom` is 2026-11-01T05:00:00.000Z and `canceledTo` is 2026-12-01T06:00:00.000Z (the clock changes in between)
- [ ] Given a got away drill, when the search body is made, then it has no `doneFrom`, `doneTo`, `from` or `to`
- [ ] Given any other drill, when the search body is made, then it has no cancel filter
- [ ] Given a got away drill, when the chip is worded, then it reads "What got away · December 2026"

## Permissions

The API decides, and nothing changes there. B497 tests that a tech gets only their own jobs and that
business B gets 404. The web asks only for the business on screen, as every drill (B266).

## Out of scope

- A link on each reason row, or on the Canceled number (it counts mistakes too)
- A cancel reason pick in the Filters drawer, and the phone
- One tech's page: it has no What got away card
