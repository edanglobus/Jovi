# Acceptance: Clear the saved reads when the session ends (B390)

Each line becomes one test with the same words. Sources in brackets, see `shape.md`.

## When the saved reads go

- [ ] Given a signed-in owner with saved reads, when they press Log out, then no saved read is left [B390, PS security]
- [ ] Given a signed-in owner with saved reads, when the API answers 401 for their current token, then no saved read is left [B390]
- [ ] Given a signed-in owner with saved reads, when the auth client reports no session (log out in another tab, a dead refresh), then no saved read is left [B390]
- [ ] Given owner A with a page open, when the session becomes owner B's with no signed-out step between, then no saved read of A is left and the page is mounted again and reads as B [B390]
- [ ] Given owner A logged out, when owner B logs in on the same tab, then the sidebar never shows A's name or business, also before B's reads answer [B390]
- [ ] Given a signed-in owner, when their token is refreshed or the same person is reported again, then the saved reads stay and the page is not mounted again [B390]
- [ ] Given a remembered session, when log out fails on the server, then the person stays signed in and the saved reads stay [B390]
- [ ] Given no one signed in, when a person logs in, then the page is not mounted again [B390]

## Answers still on their way

- [ ] Given a read on its way, when the session ends before it answers, then the answer is not in the next person's saved reads [B390]
- [ ] Given a write on its way that saves its answer (`setQueryData`), when the session ends before it answers, then nothing is saved for the next person [B390]
- [ ] Given an API call on its way, when the session ends before an OK answer, then the call answers a `session_ended` failure, also when the same person logged in again [B390]
- [ ] Given an export on its way, when the session ends before it answers, then no file is downloaded [B390]
- [ ] Given a read that failed and waits to try again, when the session ends, then it is not sent again [B390]
- [ ] Given a remembered session and a 401 whose refresh is on its way, when the session ends first, then the call is not sent again and the person is not signed back in [B390]

## New job draft

- [ ] Given a saved New job draft, when the session ends, then every New job draft is gone from the tab and other tab values stay [B390, PS security]
- [ ] Given a draft left by owner A in a tab whose session died while the page was closed, when owner B of the same business opens New job, then the form is empty [B390]
- [ ] Given a saved draft, when the same signed-in person reloads the page or their token is refreshed, then the draft comes back [V0 F1]

## Permissions

- [ ] Given owner A of business 1 logged out, when owner B of business 2 only logs in on the same tab, then no page shows a customer, job or amount of business 1 [B390, PS 8.6]

## Out of scope

- What another tab's supabase-js events do to this tab's own token. Today they change who the tab
  shows, while its `sessionStorage` token stays the old one: a log out elsewhere comes back on
  reload, and a log in as B elsewhere shows B over reads sent as A. Needs its own item
- The server side of log out, and log out on every device (B44)
- The phone app, and one shared helper for both apps
