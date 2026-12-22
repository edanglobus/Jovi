# Acceptance: Owner board: Open now, Today, Closed (B20)

Source: `reference/v0-acceptance.md` section "F7, F11 Board and calendar" (approved by Edan),
product spec F7 (owner home, card: status, tech, time elapsed, amount; daily revenue; live) and
the approved designs `design/mobile/owner-companion-today-and-dispatch/` (Today / Default) and
`design/mobile/states-today-and-dispatch/` (approved 2026-12-13). The app has no component test
runner (vitest, pure TS), so each app line tests the feature logic the screen calls
(`features/board/*.test.ts`). API lines test the route and the database function.

## Board by the business time zone (v0-acceptance F7)

- [x] Given a live job not taken yet (new or offered) whose time has come (now, or scheduled at or before now), when the owner asks the board, then it is under Open now as "needs you", with how many techs hold its offer
- [x] Given a taken job (accepted, on the way, arrived), when the owner asks the board, then it is under Open now as "in progress", with the tech's name and when its status last changed
- [x] Given a job not closed and scheduled later today in the business time zone, when the owner asks the board, then it is under Today, not under Open now
- [x] Given a job scheduled for a later day, when the owner asks the board, then it is on none of the lists
- [x] Given a job closed (done or canceled) today in the business time zone, when the owner asks the board, then it is under Closed with its amount (done) or no amount (canceled)
- [x] Given a job closed at 23:30 business time yesterday, when the owner asks the board just after midnight, then it is not under Closed, even when the phone's or server's day differs
- [x] Given jobs done today in the business time zone, when the owner asks the board, then the day's revenue is the sum of their amounts
- [x] Given a deleted job, when the owner asks the board, then it is on none of the lists

## Who sees it

- [x] Given a person without `job.view_all` in the business (a tech), when they ask the board, then the answer is 403 and the database refuses (42501)
- [x] Given someone not in the business, when they ask the board, then the answer is 404 `not_found`
- [x] Given two businesses, when the owner of one asks the board, then it shows no job of the other

## Live (product spec F7 "live", backlog "under 5 s")

- [x] Given the board is on screen and the app is in front, when a job changes, then the board reads it again within 5 seconds
- [x] Given the app goes to the background or the person leaves Today, when time passes, then the board stops asking

## Screen (design Today & Dispatch / Today, `standards/mobile/features.md`)

- [x] Given a person with `job.view_all`, when Today opens, then it shows the board: "Needs your attention" cards with "No tech yet · N min", then "In progress" rows with "tech · status" (no minutes since 2026-12-22, Edan), then later today and closed today with the day's revenue
- [x] Given minutes since a time, when a card shows, then it reads "4 min" under an hour and "1 h 5 min" after
- [x] Given the board is loading, failed to load, or the phone is offline, when Today shows, then it shows a loading, retry or offline state; a failed reload keeps the last board read, unless access is gone (403 or 404): then the held board no longer shows
- [x] Given no jobs on the board, when Today shows, then "No jobs in this view" shows with Create a job
- [x] Given a person who is owner in one business and tech in another, when Today shows, then they see the board of the first and their offers from the second

## Out of scope

- Choose a tech and Resend on a card (needs a member list route: B79), job actions menu, job detail screen for the owner, area name (B62), map, cash techs hold (B89 by-tech balances), Supabase Realtime push (see shape.md)
