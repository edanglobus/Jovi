# Acceptance: Clear the saved reads when the session ends (B390)

Each line becomes one test with the same words. Sources in brackets, see `shape.md`.

## When the saved reads go

- [ ] Given a signed-in owner with saved reads, when `logOut()` runs (no button for them yet), then no saved read is left [B390, PS security]
- [ ] Given a signed-in owner with saved reads, when the API answers 401 for their current token, then no saved read is left [B390]
- [ ] Given a signed-in owner with saved reads, when the auth client reports no session (log out in another tab, a dead refresh), then no saved read is left [B390]
- [ ] Given owner A with a page open, when the session becomes owner B's with no signed-out step between, then no saved read of A is left and the page is mounted again and reads as B [B390]
- [ ] Given owner A remembered with a page open, when B logged in remembered in another tab and A's call answers 401, then the page is mounted again and reads as B [B390]
- [ ] Given owner A remembered and B logged in remembered in another tab, when A's call answers 401 or the timed refresh runs, then the tab becomes B's with no signed-out step, B's cookie is kept and refreshes go on [B390]
- [ ] Given owner A logged out, when owner B logs in on the same tab, then the sidebar never shows A's name or business, also before B's reads answer [B390]
- [ ] Given a signed-in owner, when their token is refreshed or the same person is reported again, then the saved reads stay and the page is not mounted again [B390]
- [ ] Given a remembered session, when log out fails on the server, then the person stays signed in and the saved reads stay [B390]
- [ ] Given no one signed in, when a person logs in, then the page is not mounted again [B390]

## Answers still on their way

- [ ] Given a read on its way, when the session ends before it answers, then the answer is not in the next person's saved reads [B390]
- [ ] Given a write on its way that saves its answer (`setQueryData`), when the session ends before it answers, then nothing is saved for the next person [B390]
- [ ] Given an API call on its way, when the session ends before an answer, OK or a refusal, then the call answers a `session_ended` failure, also when the same person logged in again [B390]
- [ ] Given an export on its way, when the session ends before it answers, then no file is downloaded [B390]
- [ ] Given a read that failed and waits to try again, when the session ends, then it is not sent again [B390]
- [ ] Given a remembered session and a 401 whose refresh is on its way, when the session ends first, then the call is not sent again and the person is not signed back in [B390]
- [ ] Given a call that waits for its token, when the session becomes owner B's first, then nothing is sent in B's name and the call answers a `session_ended` failure [B390]
- [ ] Given a logo file on its way to Storage, when the session ends before it is stored, then the finish is not sent in the next person's name [B390]
- [ ] Given a token refresh between two steps of a write (business setup), when the session becomes someone else's first, then the next step is not sent [B390]
- [ ] Given owner A's refresh is on its way, when A logs out and B logs in remembered and refreshes, then B asks their own refresh and A's old answer changes nothing [B390]
- [ ] Given owner A's refresh after a 401 is on its way, when A logs out and in again before it answers ended, then A's new session stays [B390]
- [ ] Given a page open whose first refresh is on its way with owner A's cookie, when owner B logs in before it answers, then B stays signed in (box on or off) [B390]
- [ ] Given owner A's first refresh answers while owner B's log in is on its way, when B's log in with the box off is accepted, then the tab is B's [B390]
- [ ] Given owner A's refresh is on its way, when A logs out, B logs in remembered and A's answer (a new token, or ended) lands late, then the cookie is B's, also after a refresh and a reload [B390]
- [ ] Given owner A's session is ending on the server (Log out, or a 401 whose refresh answered ended), when B logs in remembered before it answers, then B stays signed in and keeps the cookie [B390]
- [ ] Given owner A's Log out is on its way, when B logs in with the box off before it answers, then B stays signed in [B390]
- [ ] Given owner A's refresh never answers, when B logs in remembered, then the log in ends within 3 s, tab-only, and A's answer after it changes nothing for B [B390]
- [ ] Given B's remembered log in waits for A's refresh or is on its way to the cookie, when B logs out first, then B is not signed back in and no cookie of B is left [B390]

## New job draft

- [ ] Given a saved New job draft, when the session ends, then every New job draft is gone from the tab and other tab values stay [B390, PS security]
- [ ] Given a draft left by owner A in a tab whose session died while the page was closed, when owner B of the same business opens New job, then the form is empty [B390]
- [ ] Given a saved draft, when the same signed-in person reloads the page or their token is refreshed, then the draft comes back [V0 F1]

## Permissions

- [ ] Given owner A of business 1 logged out, when owner B of business 2 only logs in on the same tab, then no page shows a customer, job or amount of business 1 [B390, PS 8.6]

## Out of scope

- A Log out button for signed-in owners. B393 (owner Log out button on the web)
- Tabs that share a browser: B392. Until then:
  - Box off, another tab's supabase-js events change who this tab shows, while its `sessionStorage`
    token stays the old one: a log out elsewhere comes back on reload, and a log in as B elsewhere
    shows B over reads sent as A
  - The cost of those events now that they end A's run: A's New job draft is wiped, the open form
    closes, and a write on its way answers `session_ended` though it may have been saved
  - A log out in a stale tab ends the session of whoever's cookie the browser holds, not only A's
  - A cookie answer asked by another tab, or by this tab before a reload, can still replace or clear
    B's cookie when it lands late
- The server side of log out, and log out on every device (B44)
- The phone app, and one shared helper for both apps
