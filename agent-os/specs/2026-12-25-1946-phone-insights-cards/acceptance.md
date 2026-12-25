# Acceptance: phone Insights, unpaid money and estimates (B593)

Each line becomes one test with the same words. (P) = from `../2026-12-22-2030-insights-v4`, (W) = as the web's line in
`../2026-12-24-0530-insights-to-act-on`.

## Unpaid

- [ ] Given $1,240 unpaid with $420 over 30 days, then the row says "$1,240 unpaid" and "$420 for over a month" (W)
- [ ] Given money unpaid but none over 30 days, then the row says only "$820 unpaid" (W)
- [ ] Given nothing unpaid, then the row says "Nobody owes you money", with no line (W)

## Estimates

- [ ] Given 2 waiting for $860 and 6 of the last 10 approved, then the row says "2 estimates waiting" and "$860, 6 of your last 10 became jobs"; given 1 waiting, "1 estimate waiting"
- [ ] Given none waiting, then the row says only "6 of your last 10 became jobs"
- [ ] Given one sent estimate, then the row says "Your one estimate became a job", "is waiting" with its money, or "was declined" (W)
- [ ] Given no sent estimate, then the row says "No estimates sent yet", with no line (W)

## The card

- [ ] Given a month, then the card has Unpaid first and Estimates second, and stands between the four numbers and Where the money went (P)
- [ ] Given the numbers don't add up, then each still shows as sent
- [ ] Given either row, then it opens nothing and has no arrow
- [ ] Given an earlier month, then the card says "Today" over the same numbers, and the running month doesn't (W)
- [ ] Given another month is picked, then the ask is the same, with no month in it
- [ ] Given a month with no job, then the card still shows
- [ ] Given fewer than 10 jobs ever, one tech's page or one of the four parts, then the card doesn't show and is not asked for (W)

## States

- [ ] Given the read is on its way, then the card has one row, "Loading your numbers…", and no number
- [ ] Given the read fails with nothing read, then the card says "Unpaid money and estimates couldn't load" with Try again, and the rest of Insights stays (W)
- [ ] Given an answer and then a failed read, then the rows stay, with a line that they are from before
- [ ] Given Insights shows again, comes to the front or Try again is pressed, then the card is read again with the month

## Permissions

- [ ] Given `analytics.view_all` in no business, then nothing is asked and there is no card
- [ ] Given `analytics.view_all` only in the second business, then the ask is about that one
- [ ] Given a 403 or 404, then the card is gone with its numbers, and none comes back when the next read fails
- [ ] Given another person or business, then the first one's money never shows under it (W)

## Shared and size

- [ ] Given the words both apps say, then they are in `insightTexts`, and neither app has a second copy
- [ ] Given the web's Insights tests, then they pass unchanged
- [ ] Given the phone's Metro config, when `@jovi/shared` asks for `./contract/openapi`, then the phone gets nothing; another package's file of that name still comes
- [ ] Given the code of the phone, `@jovi/ui` and `@jovi/shared`, when it is scanned, then nothing calls `buildOpenApi`
- [ ] By hand: both platforms' bundles are no bigger than their base, and `bundle-limit.json` is unchanged
- [ ] By hand, at 393 and at 320 with large text: nothing is cut or scrolls sideways

## Old line this replaces

- `insights.test.ts`: "Given Insights, then no row or words about unpaid money, estimates or customers to call again show" becomes
  "Given Insights, then no row or words about customers to call again show". `/insights/parts/unpaid` still shows Insights

Out of scope: see `shape.md`.
