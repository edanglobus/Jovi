# Acceptance: Web session follow-ups (B442)

Each line becomes one test with the same words. Row numbers are in `shape.md`. Sources: B442, B394,
B390 and B118 (backlog rows and their specs), PS security (`product-spec.md`, Encryption and secrets).
Web lines go in `session-owner.test.ts` with its servers and tabs fakes.

## A log out reaches a tab that could not open

- [ ] Given owner A in two box-off tabs and the second's opening refresh failed (503 or no network), when A logs out in the first, then the second shows log in, also after a reload that can refresh, and its own session is ended at Supabase [B442, B394, row 35]
- [ ] Given that second tab with a New job draft of A, when A logs out in the first, then the draft is gone from the second [B390, row 35]
- [ ] Given a box-off tab of owner A whose opening refresh failed, when a log out message of A from before that log in or one of B arrives, then a reload that can refresh shows A [B394, row 37]
- [ ] Given a box-off tab of owner A whose opening refresh failed and B's log in (box on or off) on its way there, when A logs out in another tab and then B's log in answers, then the tab shows B, also after a refresh and a reload [B396, row 38]
- [ ] Given a box-off tab of owner A whose opening refresh failed and A's new log in on its way there, when a log out message of A from before it is settled arrives, then the new log in stays, also after a reload [B394, row 39]

## The later log out counts

- [ ] Given a box-off tab of owner A that is still opening, when a log out message of A from after that log in arrives and then one from before it, then the tab shows log in, also after a reload [B442, row 42]

## The retry line stays

- [ ] Given a tab-only session with the left-over flag whose log out is on its way, when a 401 lands and then the log out fails, then the person stays signed in, the retry line shows and a retry that works shows log in, also after a reload [B442, B118, row 43]
- [ ] Given a tab-only session with the left-over flag whose log out is on its way, when a 401 lands and then the log out works, then the log in page shows, also after a reload [B442, row 44]
- [ ] Given a tab-only session with the left-over flag whose log out failed, when a 401 lands, then the person stays signed in and a retry that works shows log in, also after a reload [B442, row 45]
- [ ] Given a tab-only session with the left-over flag whose log out is on its way, when Supabase refuses the tab's refresh and then the log out fails, then the person stays signed in and a retry that works shows log in, also after a reload [B442, row 46]
- [ ] Given a tab whose log out failed and then worked, when the person logs in again with the box off and a 401 lands, then the log in page shows [B118, row 50]

## API: skipped cookies are counted

- [ ] Given 100 cookies with valid names, when any of the three web session routes runs, then one warning says how many were cleared without a log out at Supabase: 96 for start, 95 for refresh and log out [B442, PS security]
- [ ] Given at most 4 older cookies, when any of the three routes runs, then no such warning is logged [B442]

## Permissions

- [ ] Given that warning, when it is read, then it holds the count and no user id, session id, token or cookie value [B118, PS security]

## Out of scope

- An access token the page can't read, frozen tabs, a remembered tab's late refresh: see `shape.md`
