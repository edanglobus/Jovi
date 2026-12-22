# Acceptance: Today API (B375)

Source: `../2026-12-22-0900-ux-review/acceptance.md`, section "Today says what needs you first". Each
line becomes one test. "Today" is `getBoard`; times are in the business time zone.

## Needs you

- [x] Given a job with no tech, a late tech, a job not closed from an earlier day, a question on a line and a balance on settle-up day, then each is listed once with its reason, in that order: late, no tech, not closed, question, balance
- [x] Given an accepted job 14 minutes past its start, then it is not late; at 15 minutes it is
- [x] Given two jobs not closed from earlier days, then they are one row with their count, the oldest day and job, and the tech's name only when they are all one tech's
- [x] Given no such job, question or balance, then the list is empty and the count is 0
- [x] Given a late job, then its row has the tech's phone; null when none is saved
- [x] Given a balance and a day that is not the settle-up day, then no balance is listed; techs who are even are never listed
- [x] Given a balance row, then it has the jobs since the last settle-up and when that was
- [x] Given an answered question, then it is not listed
- [x] Given more than 50 rows, then the first 50 are listed and the count says them all

## Your techs

- [x] Given a tech on the way or arrived today, then the answer has that job now
- [x] Given a tech with an accepted job whose start has passed, then that job is now
- [x] Given a tech with only a later accepted job today, then they are free until its start
- [x] Given a tech with nothing left today, then they are free with no end
- [x] Given a tech whose only started job is left open from an earlier day, then they are free
- [x] Given a tech marked unavailable, then `available` is false

## The day

- [x] Given jobs that start today, then totals count them, the done and the in progress ones, and add what is booked; canceled, deleted and other days' jobs are left out
- [x] Given open and settled entries, then the balances are those of `ledger.balances`, and the read uses an index (`hot_query_plans.sql`)
- [x] Given balances, then `techsOweCents` adds only what techs owe
- [x] Given a settle-up weekday, then its next date is today on that day, else the next one

## Who sees what

- [x] Given no `team.manage`, then every phone is null
- [x] Given no `balance.view_all`, then no question or balance is listed and `techsOweCents` is null
- [x] Given `balance.view_all` without `balance.view_own`, then the rest of the board still shows, with no question or balance
- [x] Given only one of `team.manage` and `balance.view_all`, then only what that one shows is there
- [x] Given an erased tech with a balance and an open question, then both rows show with no name, and no phone
- [x] Given another business's jobs, techs, questions and balances, then none show
- [x] Given the new functions, when the API role or any app role calls them itself, then it is refused
- [x] Given a real database, when an owner reads `GET /v1/board`, then the new fields come with the old ones

## Out of scope

- The screens and their words, "Nothing needs you right now" too (B346, B352), and the assign sheet (B377)
- `getBoard`'s older lists stay as they are, not paged
