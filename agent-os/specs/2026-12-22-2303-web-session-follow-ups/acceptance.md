# Acceptance: Web session follow-ups (B442)

Each line becomes one test with the same words. Row numbers are in `shape.md`. Sources: B442, B394,
B390 and B118 (backlog rows and their specs), PS security (`product-spec.md`, Encryption and secrets),
SR (security review of this spec, 2026-12-22). Web lines go in `session-owner.test.ts` with its
servers and tabs fakes; the lines about the page go in `session-end.dom.test.tsx`.

"Pressed with the flag" means: a tab-only session with the left-over flag up, where Log out was pressed.

## A log out reaches a tab that could not open

- [x] Given owner A in two box-off tabs and the second's opening refresh failed (503 or no network), when Supabase answers again and A logs out in the first, then the second shows log in, also after a reload, and its own session is ended at Supabase [B442, B394, row 35]
- [x] Given that second tab and Supabase still down for it, when A logs out in the first, then no token is left in the second and a reload once Supabase answers shows log in [SR 9, row 35]
- [x] Given that second tab with a New job draft of A, when A logs out in the first, then the draft is gone from the second [B390, row 35]
- [x] Given owner A in two box-off tabs and the second's opening refresh on its way, when A logs out in the first and then that refresh is refused, or fails (503), then the second shows log in, also after a reload that can refresh [SR 11, row 36]
- [x] Given a box-off tab of owner A whose opening refresh failed, when a log out message of A from before that log in or one of B arrives, then a reload that can refresh shows A [B394, row 37]
- [x] Given a box-off tab of owner A whose opening refresh failed and B's log in (box on or off) on its way there, when A logs out in another tab and then B's log in answers, then the tab shows B, also after a refresh and a reload [B394, B396, row 38]
- [x] Given a box-off tab of owner A whose opening refresh failed and A's new log in on its way there, when a log out message of A from before it is settled arrives, then the new log in stays, also after a reload [B394, row 39]
- [x] Given a box-off tab of owner A whose opening refresh failed and B's log in on its way there, when A logs out in another tab, a refresh of A lands and then B's log in fails, then the tab shows log in and holds no token, also after a reload [SR 11, row 40]
- [x] Given a box-off tab of owner A that is still opening, when a log out message of A from after that log in arrives and then one from before it, then the tab shows log in, also after a reload [B442, row 42]

## A dead session takes the data away, not the retry

- [x] Given a session pressed with the flag whose log out is on its way or failed, when a 401 lands or Supabase refuses the tab's refresh, then no saved read, New job draft or mounted page of the person is left, no token is stored in the tab, and once the log out has failed the retry line and the Log out button show [B442, B390, PS security, SR 1, rows 43, 45, 46]
- [x] Given a session pressed with the flag whose log out failed, when a 401 lands, then the tab's session is ended at Supabase [SR 1, row 45]
- [x] Given that small card, when Log out is pressed and it works, then the log in page shows, also after a reload; when it fails again, then the card stays [B442, B118, rows 43, 45, 46]
- [x] Given a session pressed with the flag whose log out is on its way, when a 401 lands and then the log out works, then the log in page shows, also after a reload [B442, row 44]
- [x] Given that small card, when a late token of supabase-js for that person arrives, then no one is signed in, no token is stored and the card stays [SR 1, row 55]
- [x] Given a session pressed with the flag, a call with A's old token and B's log in on their way and A's new token held back, when the call's 401 lands and then B's log in fails, then no token is stored and the card stays [SR 1, row 55]
- [x] Given a tab whose log out failed and then worked, when the person logs in again with the box off and a 401 lands, then the log in page shows, with no retry line [B118, row 50]

## A reload after a press never opens the person from the cookie

- [x] Given that small card and the API down, when the page is reloaded, then the log in page shows, and also at each later reload of this tab once the API answers again [B442, SR 2, row 52]
- [x] Given that log in page, when a person logs in with the box on and reloads, then the tab shows that person [B118, row 52]
- [x] Given a session pressed with the flag whose log out failed and a second box-off tab of the same person, when they log out in the second and its `endWebSession` fails too, then the first shows log in, also after a reload once the API answers again [SR 3, row 51]
- [x] Given a session pressed with the flag whose log out failed and no 401, when the page is reloaded and then a 401 lands, then the small card shows [B442, row 53]

## A log out that ended meanwhile is still told

- [x] Given owner A remembered in one tab and in a second box-off tab, when A's log out is on its way in the first, a 401 lands whose refresh answers 422, and then the log out fails, then both tabs show log in, also after a reload [SR 4, row 48]
- [x] Given owner A's remembered log out on its way, when a 401 lands whose refresh answers 200 for B and then the log out fails or works, then the tab shows B, also after a refresh and a reload [SR 5, row 54]

## API: skipped cookies are counted

- [x] Given 100 readable cookies of one person, all older than the session in use where the route has one, when any of the three web session routes runs, then one warning says how many were cleared without a log out at Supabase: 96 for start, 95 for refresh and log out [B442, PS security]
- [x] Given at most 4 older cookies, when any of the three routes runs, then no such warning is logged [B442]
- [x] Given 4 older cookies and some that can't be read, when any of the three routes runs, then all are cleared and no such warning is logged [B442, SR 10]

## Permissions

- [x] Given that warning, when it is read, then it holds the count and no user id, session id, token or cookie value [B118, PS security]

## Out of scope

- A new tab after a failed log out, an access token the page can't read, frozen tabs, a remembered
  tab's late refresh: see `shape.md`
