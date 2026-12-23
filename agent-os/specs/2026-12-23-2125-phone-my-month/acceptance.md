# Acceptance: phone My month, My week and employers compared (B462)

Each line becomes one test with the same words. (P) = from "Screens" in `../2026-12-22-2030-insights-v4/acceptance.md`.
Bright Home and Apex are the employers in the pictures.

## My month

- [x] Given Look back, then My month shows with an employer, This month with any other business, and both for a person with both
- [x] Given December 22 with 4 priced booked jobs, then the first card says what was earned and "About $2,438 by December 31, with the 4 jobs you have booked", and only it is tinted (P)
- [x] Given a finished month, then it says "You earned in November" with no booked line, no Today and no To settle
- [x] Given a balance of -31000, 6300 or 0, then the row says "You owe $310.00", "Bright Home owes you $63.00", or is not there
- [x] Given a day with no job, one that paid $0 and one below $0, then the first has no amount and the others show theirs
- [x] Given a tech taps a day in My month, then My week opens on that week and that employer; a day after today is no button (P)
- [x] Given a job type with `isTooFew`, then its line says "too few to compare" and it is never the blue bar
- [x] Given `bestDay`, `bestMonth` or the job type title is null, then the topic is the title and none is full blue
- [x] Given `firstJobs` with 3 jobs, then the page shows those jobs, "7 more jobs and your charts show here", and no charts (P)
- [x] Given a chart, then each value can also be read as text, with a screen reader and without color (P)

## My week

- [x] Given the week of December 14, then the days with jobs show newest first with the API's amounts, to the cent
- [x] Given a job with parts and one without, then the lines say "$260.00 less $55.00 parts, your 35%" and "$135.00, your 35%"
- [x] Given $13 less, under $1 apart, a running week or no `before`, then the line says what `shape.md` says for each
- [x] Given the arrows, then the week asked is 7 days away, also over a new year, and there is no next in the running week

## Compare

- [x] Given a tech with 2 employers, then Compare opens first, shows each one's money and no total of both, also in no spoken text (P)
- [x] Given a tech with 1 employer, then there is no Compare (P)
- [x] Given averages shown as $68 and $76, then the words say "$8 more a job"; with under 3 jobs at one, that half is left out
- [x] Given types with the same `key`, then they are one row with the best pay marked; under 3 jobs at one, "Too few to compare" and no mark
- [x] Given 3 employers, then each has its own row and chart, and nothing scrolls sideways

## States

- [x] Given loading, offline or failed with nothing read, then the words show, with Try again for the last two; an answer already read stays, with a line over it
- [x] Given a month with no job done, then "$0" and "No finished jobs in November" show, with no days and no job types
- [x] Given another month is loading, then no number of the month before shows under its name
- [x] Given the business's day is December 31 and the phone's is January 1, then the page is December and today is the 31st
- [x] Given two employers in different months, then Compare asks both for the earlier one
- [x] Given two employers in different months, then the arrows of Compare still work, whichever is first
- [x] Given a balance that was read and then failed, then a line says it is old, only where it shows
- [x] Given the page shows again or a tap on Try again, then the settle-up dates are read again too, but no read that is off
- [x] Given 320 wide or large text, then cards stack, the calendar is a list of days worked and nothing is cut; also at 393 nothing scrolls sideways (P)
- [x] Given any of these screens, then no time on job, no pay per hour and no customer shows (P)
- [x] Given the app's bundle, then it stays under `bundle-limit.json` with no new library

## Permissions

- [x] Given a 403 or 404, then no number stays on screen and none comes back when the next read fails
- [x] Given a balance that was read, when it is refused and the next read gets no answer, then no To settle shows
- [x] Given Compare and one employer refused, then its money, chip and name go and the other's page stays
- [x] Given another person signs in, then no number, month or chip of the first shows
- [x] Given any ask, then it has one `businessId`, only employers' ids, and no `techId`; of balances only the person's own row is used

## Old lines this replaces

Only these change; every other test stays.

- `insights.test.ts`: `myMonthLine`, `myMonthBestDays`, `myMonthJobTypes`; the two My month state lines that use them; "shows
  the This month link to a tech" and "a person in two businesses" (This month now skips employers); the Look back line "Your
  earnings and best job types" (now only for someone with neither right)
- `remove-monthly-goal.test.ts`: the three `typeof` lines, now about the new page; still no goal
- `money-screen.test.ts`: Look back's order gets My month after This month; a tech has My month in its place

Out of scope: see `shape.md`.
