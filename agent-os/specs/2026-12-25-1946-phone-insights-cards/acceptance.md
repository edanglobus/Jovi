# Acceptance: phone Insights, unpaid money and estimates (B593)

Each line becomes one test with the same words. (P) = from `../2026-12-22-2030-insights-v4`, (W) = as the web's line in
`../2026-12-24-0530-insights-to-act-on`.

## Unpaid

- [x] Given $1,240 unpaid with $420 over 30 days, then the row says "$1,240 unpaid" and "$420 for over a month" (W)
- [x] Given money unpaid but none over 30 days, then the row says only "$820 unpaid" (W)
- [x] Given nothing unpaid, then the row says "Nobody owes you money", with no line (W)

## Estimates

- [x] Given 2 waiting for $860 and 6 of the last 10 approved, then the row says "2 estimates waiting" and "$860, 6 of your last 10 became jobs"; given 1 waiting, "1 estimate waiting"
- [x] Given none waiting, then the row says only "6 of your last 10 became jobs"
- [x] Given one sent estimate, then the row says "Your one estimate became a job", "is waiting" with its money, or "was declined" (W)
- [x] Given no sent estimate, then the row says "No estimates sent yet", with no line (W)

## The card

- [x] Given a month, then the card has Unpaid first and Estimates second, and stands between the four numbers and Where the money went (P)
- [x] Given the numbers don't add up, then each still shows as sent
- [x] Given either row, then it opens nothing and has no arrow
- [x] Given an earlier month, then the card says "Today" over the same numbers, and the running month doesn't (W)
- [x] Given another month is picked, then the ask is the same, with no month in it
- [x] Given a month with no job, then the card still shows
- [x] Given fewer than 10 jobs ever, one tech's page or one of the four parts, then the card doesn't show and is not asked for (W)

## States

- [x] Given the read is on its way, then the card has one row, "Loading your numbers…", and no number
- [x] Given the read fails with nothing read, then the card says "Unpaid money and estimates couldn't load" with Try again, and the rest of Insights stays (W)
- [x] Given an answer and then a failed read, then the rows stay, with a line that they are from before
- [x] Given Insights shows again, comes to the front or Try again is pressed, then the card is read again with the month

## Permissions

- [x] Given `analytics.view_all` in no business, then nothing is asked and there is no card
- [x] Given `analytics.view_all` only in the second business, then the ask is about that one
- [x] Given a 403 or 404, then the card is gone with its numbers, and none comes back when the next read fails
- [x] Given the month is refused, then the card's numbers leave memory, and a month that is back starts the card again
- [x] Given another person or business, then the first one's money never shows under it (W)

## Shared and size

- [x] Given the words both apps say, then they are in `insightTexts`, and neither app has a second copy
- [x] Given the web's Insights tests, then they pass unchanged
- [x] Given the phone's Metro config, when `@jovi/shared` asks for `./contract/openapi`, then the phone gets nothing; another package's file of that name still comes
      (with the next line: "Given the shared package's door" in `scripts/phone-size-cuts.test.mjs`)
- [x] Given the code of the phone, `@jovi/ui` and `@jovi/shared`, when it is scanned, then nothing calls `buildOpenApi`
- [x] By hand: both platforms' bundles stay under the limit, and `bundle-limit.json` is unchanged; +3.7 KB, accepted
      (#929 made the same cut first, so the base has it. See "App size" in `shape.md`)
- [x] By hand, at 393 and at 320 with large text: nothing is cut or scrolls sideways

## Old line this replaces

- `insights.test.ts`: "Given Insights, then no row or words about unpaid money, estimates or customers to call again show" becomes
  "Given Insights, then no row or words about customers to call again show". `/insights/parts/unpaid` still shows Insights

Out of scope: see `shape.md`.
