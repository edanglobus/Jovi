# Shape: login answers the person's name (B483)

Source: backlog B483 (design review 2026-12-22), the approved picture
`design/v4/ux-review/web-today.png` ("Good morning, Avi"; "Avi Cohen" over the email). It builds
point 2 of issue #641. Point 1 there (switch business) stays open.

## Contract

`GET /v1/me/login`, `signed_in`, no input. Answer:

| Field      | Value                                                            |
| ---------- | ---------------------------------------------------------------- |
| `email`    | as today                                                         |
| `username` | as today, or null                                                |
| `name`     | new: the person's own name; null when they never gave one (`""`) |

- Errors as today: 404 `login_not_found`, 503 `database_busy`
- Only added to: an installed phone app drops the unknown field. `name` is optional in the contract,
  so a new web page still reads an answer of an older API (a rollback)
- `PUT /v1/me/username` and `POST /v1/me/email/confirm` keep `myLoginSchema`, without a name

## What each place shows

| Place               | With a name                      | No name (null, missing, blank)                | Read loading, 404 or failed |
| ------------------- | -------------------------------- | --------------------------------------------- | --------------------------- |
| Today title         | "Good morning, Avi" (first word) | "Good morning"                                | "Good morning"              |
| Sidebar, phone menu | "Avi Cohen", the email under it  | as today: username over email, else the email | as today: no footer         |

A username is never used in the greeting. Before the board is read the title stays "Today".

## Decisions

- **One small migration** (corrected in the build): the API's role `jovi_api` has no table grants (ADR
  0014), so a direct read of `identity.users` is refused. The store method `nameOf(userId)` calls a new
  definer function `identity.my_name()` with `db.asCaller`: the caller's own live row (`auth.uid()`), no
  id taken, granted to `jovi_api` only. No table, column or policy changes. `user_login_of` also serves
  log in, and changing its columns needs a `DROP`. A name read that fails is a failed request, never a null
- **Part of the day keeps the rule of B346**: the business clock (`board.timeZone`), never the
  browser's: before 12:00 morning, before 17:00 afternoon, then evening. Only the name is new. The
  day line under it stays the board's own business day
- **One read**: the query (key `["shell", "login"]`, 5 minutes) moves down to `features/ui` as
  `myLoginQuery`, like `myBusinessesQuery`; the shell and Today share it. Today never waits for it
- **First name**: `firstNameOf` in `features/ui`, moved down from the join page. Jobs and team keep
  theirs (they have other fallbacks, and PR 784 is open near them)
- **No name in the phone app**: nothing there shows it

## Files

- `packages/shared/src/contract/identity.ts`, `src/index.ts`, `apps/api/openapi.yaml`: done with this spec
- `apps/api/src/modules/identity`: `application/ports.ts`, `application/password-logins.ts`,
  `adapters/db/user-logins.repo.ts`, `adapters/db/user-logins.memory.ts`
- `supabase/migrations/20261223223100_my_name.sql`, `supabase/tests/my_name.sql`, one line in
  `supabase/tests/business_isolation.sql` (the functions `jovi_api` may call)
- `apps/web/src/features/ui`: new `my-login.ts`, `first-name.ts`, and `index.ts`
- `apps/web/src/features/shell`: `hooks/use-sidebar-people.ts`; `api.ts` goes (its one read moved)
- `apps/web/src/features/dashboard`: `today.ts` (`greeting`), `pages/dashboard-page.tsx`
- `apps/web/src/features/join/pages/join-page.tsx`: uses `firstNameOf`
- `apps/web/src/i18n/en.ts`: one key by `dashboard.greeting.*` (line 200). PR 776 adds a line near 1000
- `apps/web/AGENTS.md`: the shell and dashboard lines

## Existing tests that change

- `apps/api/.../http/password-logins.routes.test.ts`: every exact `myLogin` body gains `name: "Sam"`
  (`person()` signs up as Sam). Answers of set username and confirm email don't
- `shell-v4.dom.test.tsx`: its username line stays as the no name case; the name line is new
- Must pass unchanged: the B346 greeting tests in `today-page.dom.test.tsx` (their login read has no
  name; the name lines are new tests), `get-started.dom.test.tsx`,
  `log-out-small-window.dom.test.tsx`, the existing tests of `session-end.dom.test.tsx`, settings and
  phone login tests. Not touched: `notifications-panel.dom.test.tsx` (PR 776)
