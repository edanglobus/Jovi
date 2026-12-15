# Shape: Web "Stay logged in for 30 days" (B118)

## Scope

Edan's decision on issue 111 (2026-12-14): owners may stay logged in on the owner web for 30
days through an optional checkbox, **off by default**. With the box off the session stays
tab-only exactly as B97 built it (memory + the tab's `sessionStorage`). This slice adds the box
and the remembered session, with the security rules of the decision written down and tested.

## The security rules (issue 111) and how this design meets each

1. **The long-lived refresh token is kept only when the box is ticked, and never where other
   scripts can read it.** A safer store than `localStorage` fits: an **HttpOnly cookie set by the
   API**. No script on the page (ours, an extension's, an injected one) can read it, so an XSS
   can't carry a 30-day token away. IndexedDB or WebCrypto-wrapped storage was weighed and
   refused: a script on the page can read or decrypt them the same way. With the box ticked the
   web keeps only the **access token, in memory** (1 hour), nothing in `sessionStorage` or
   `localStorage`. With the box off nothing changes and the cookie routes are never called
2. **Refresh tokens rotate on every use; a reused one ends the session.** Supabase Auth does this
   when `refresh_token_rotation_enabled` is on and the reuse interval is short. Both are already
   in Terraform for every hosted project (`infra/terraform/modules/supabase-project/main.tf`:
   `refresh_token_rotation_enabled = true`, `security_refresh_token_reuse_interval = 10`), and the
   local CLI defaults match (the repo has no `supabase/config.toml`; learnings 2026-12-14). A test
   pins those two values. The API holds the token only for the length of one call and always
   asks Supabase to rotate it: every start, refresh and log out sends the new token back in the
   cookie. A token used twice (more than 10 s apart) makes Supabase end the whole session, and
   the API answers 422 `session_invalid` and clears the cookie
3. **30 days is a hard limit from log in, no sliding.** The server marks a remembered session by
   setting `auth.sessions.not_after = created_at + 30 days` (the session's `created_at` is the log
   in; rotation keeps the same session). Supabase Auth refuses to refresh a session past its
   `not_after` (GoTrue `Session.CheckValidity`, free plan; it does not need the Pro-plan
   time-box). Only the API writes it, through a definer function granted only to `jovi_api`, and
   it can only move earlier, never later (`least`). The API also checks it on every refresh
   (belt and braces, and testable without GoTrue). The cookie's `Max-Age` ends at the same time.
   Even a copied cookie used straight against Supabase stops at day 30
4. **Log out ends it on the server.** `POST /auth/web-session/log-out` rotates the cookie token
   once to learn its session, deletes that `auth.sessions` row and its refresh tokens (definer
   function, same way `identity.disable_member` already ends sessions) and clears the cookie.
   If Supabase Auth can't be reached it answers 503, keeps the cookie and the web stays signed
   in with an error, so the person never thinks they logged out when they did not
5. **Disabling a tech or owner ends remembered sessions like any other.** A remembered session is
   a normal Supabase session, so `identity.disable_member` (and removing a person, B46) deletes
   it with the rest. The next refresh answers 422 `session_invalid` and clears the cookie. When B117 changes who
   is signed out (only with no other active business), remembered sessions follow it unchanged

## Design

1. **Contract** (`packages/shared/src/contract/identity.ts`, written in this spec): three public
   routes under `/auth/web-session`, outside `/v1` (no bearer, the cookie proves the person):

   | id                  | method, path                     | body               | answer                                        | errors                                                                                                           |
   | ------------------- | -------------------------------- | ------------------ | --------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
   | `startWebSession`   | `POST /auth/web-session`         | `{ refreshToken }` | 200 `{ accessToken, expiresAt }` + cookie     | 422 `session_invalid`, 403 `web_header_missing`, 429 `rate_limited`, 503 `auth_unavailable`, 503 `database_busy` |
   | `refreshWebSession` | `POST /auth/web-session/refresh` | none               | 200 `{ accessToken, expiresAt }` + new cookie | same as start (422 clears the cookie)                                                                            |
   | `endWebSession`     | `POST /auth/web-session/log-out` | none               | 204, cookie cleared                           | 403, 429, 503 `auth_unavailable` (cookie kept), 503 `database_busy`                                              |

   The answer never holds a refresh token. `WEB_SESSION_HEADER` (`x-jovi-web: 1`) is required on
   all three (403 without it): a cross-site form can't send it and a cross-site script can't
   without CORS, which these routes never allow
2. **Cookie**: `__Secure-jovi_web_session=<refresh token>; HttpOnly; Secure; SameSite=Strict;
   Path=/auth/web-session; Max-Age=<seconds until not_after>`. Cleared with `Max-Age=0`. The
   token never goes into a log line, error, Sentry event or answer body
3. **Same origin**: the web calls these routes on its own origin (relative `/auth/web-session/*`),
   so the cookie is first-party and `SameSite=Strict` holds (`*.run.app` names are different
   sites, a cross-site cookie would be blocked by Safari and Firefox). Local dev: the Vite dev
   server forwards `/auth/web-session` to the API (`vite.config.ts` `server.proxy`). Hosted: the
   web hosting item (B107) must forward `/auth/web-session/*` to the API on the web's origin
   (load balancer path rule or hosting rewrite). Until then the box works locally only
4. **API, identity module**: `application/web-sessions.ts` (start, refresh, end; clock injected),
   `adapters/http/web-sessions.routes.ts` (header check, cookie read and write with `hono/cookie`,
   in-memory limiter per address from `platform/rate-limit.ts`: 30 calls per 10 minutes),
   `adapters/db` calls of the definer functions through `db.asSystem`. The session port
   (`integrations/auth-session`, already passed to identity, so `app.ts` does not change) gains
   `refresh(refreshToken)`: Supabase `POST /auth/v1/token?grant_type=refresh_token`, answering
   `{ session, userId, sessionId }` (session id read from the new access token that Supabase
   just sent over TLS), `ended` for a 4xx (unknown, used, revoked, past `not_after`) and throwing
   `LoginUnavailable`-style for 5xx or network. The fake keeps sessions in memory and models
   rotation, reuse and `not_after`
5. **Database** (new migration, no new table): definer functions granted only to `jovi_api`, no
   caller check (no caller yet, like the SMS login functions):
   - `identity.remember_web_session(session_id uuid, user_id uuid) returns timestamptz`: sets
     `not_after = least(coalesce(not_after, 'infinity'), created_at + interval '30 days')` on that
     user's session, answers it; null when there is no such session
   - `identity.web_session_ends_at(session_id uuid) returns timestamptz`: the session's
     `not_after`; null when the session is gone or was never remembered
   - `identity.end_web_session(session_id uuid) returns void`: deletes the session's
     `auth.refresh_tokens` and the `auth.sessions` row (as `disable_member` does)
     `scripts/db/supabase-stub.sql` gets `auth.sessions.not_after timestamptz` (hosted Supabase
     already has the column). The new functions join the list in `tests/business_isolation.sql`
6. **API flows**
   - start: header, limit; `refresh(body token)` (the token the page saw is now used); ended ->
     422; `remember_web_session(sessionId, userId)` -> null -> 422; set cookie with the new token
     and `Max-Age` to `not_after`; answer the access token
   - refresh: header, limit; no cookie -> 422; `refresh(cookie)`; ended -> 422 + clear cookie;
     `web_session_ends_at(sessionId)` null or past -> `end_web_session`, 422 + clear cookie;
     else set the new cookie, answer the access token
   - log out: header, limit; no cookie -> 204; `refresh(cookie)`; ended -> clear cookie, 204;
     else `end_web_session(sessionId)`, clear cookie, 204. Auth down -> 503, cookie kept
7. **Web** (`apps/web/src/features/auth/`):
   - Log in page: a "Stay logged in for 30 days" checkbox, **unchecked** every time the page
     opens, on the phone step under the number (the design puts it under the password on the
     Email or username tab; B134 moves it there with the same component). Its value is read
     when the code is accepted
   - Box off: the B97 path, unchanged (tab storage, supabase-js refreshes)
   - Box on: right after the code is accepted the web calls `startWebSession` with the new
     refresh token, then forgets the whole supabase-js session (memory only client, no
     `storage` write, `autoRefreshToken` off, never `signOut` on it, which would end the
     session). From then on a small `web-session.ts` keeps the access token in memory, asks
     `refreshWebSession` 60 s before `expiresAt`, and hands the token to Realtime
     (`realtime.setAuth`). If start fails the log in finishes tab-only (never more persistence
     than asked)
   - Opening the web with no tab session: one `refreshWebSession` call; 200 signs in (remembered),
     422 shows log in. Log out (and a 401 from the API for the current token) in remembered mode
     calls `endWebSession`, then clears memory; a 503 keeps the person signed in and shows the
     retry error
   - `supabase-auth-client.ts` stays the only supabase-js importer; the cookie calls go through
     the shared typed client with a same-origin base and the header
8. **Works for both log in ways**: start takes any fresh Supabase refresh token, so the phone
   code (supabase-js `verifyOtp`, today) and the API's password log in of B134 (ADR 0020, which
   answers a `loginSession` with a refresh token) both hand it over the same way

## Decisions (small, reversible, autopilot)

- **HttpOnly cookie over `localStorage`**: issue 111 asks for the safer store if one fits; one
  does, at the cost of three small API routes and a same-origin path. Security-reviewer checks it
- **`auth.sessions.not_after` as the trusted marker**, not a new table: the marker sits on the
  session itself, Supabase Auth enforces it, only `jovi_api` can set it, and it needs no Pro plan.
  Writing `auth.sessions` follows `disable_member`'s precedent; the same hosted check applies
- **Cap from log in, not from ticking**: `created_at` of the auth session, so a session can never
  be stretched past 30 days from the moment the person proved who they are
- **Header + SameSite=Strict + no CORS** as the CSRF guard; no origin config needed
- **Rate limit** in memory per address (30 per 10 minutes); Supabase limits refresh as well
- **No hosted setting change**: rotation and reuse interval are already in Terraform. Not using
  the Pro-plan session time-box

## Routes

`startWebSession`, `refreshWebSession`, `endWebSession` (above). Written in the contract now;
`test-writer` adds them to `identityRoutes` and runs `pnpm contract` with the red tests.

## Out of scope

- Hosting the web with `/auth/web-session/*` forwarded on its origin: B107 (blocked on the dev
  environment). Until then the box is real only in local dev
- Turning the box on from the API's password log in in one call (`remember` in the log in body): B134 may add it
- A message when "stay logged in" could not be set up (log in still works tab-only)
- Devices list and "log out everywhere" (Login & security, B44); session expired modal
- Remembered sessions on the phone app (it already keeps its session in secure storage)
- Asking again for the box after 30 days in a different way than the normal log in page

## Why 422, not 401, for `session_invalid`

`RouteError` allows no 401 (401 is the `/v1` auth gate's), and the shared client signs the
person out on any 401. A dead remembered session is a plain "log in again" answer of these
public routes, like `code_invalid` (422) on the SMS verify route.
