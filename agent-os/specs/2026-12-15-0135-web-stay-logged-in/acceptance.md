# Acceptance: Web "Stay logged in for 30 days" (B118)

Source: Edan's decision on issue 111 (2026-12-14: yes, optional, off by default, the four
security rules), backlog row B118, the approved design
`design/web/new-communication-and-system-web/auth-log-in-default.png` ("Stay logged in for 30
days"), product-spec 8.6 (1-hour JWT, rotating refresh token), v0-acceptance ("Disabling a tech
blocks that business at once; their sessions end only if they have no other active business"),
web log in spec `2026-12-14-2205-web-login` (B97 session rules stay), security design review
2026-12-15 (nine points, mapped in `shape.md` "Review points"). Each line says where it is tested.

## Log in page (web, dom and node tests)

- [ ] Given `EXPO_PUBLIC_WEB_STAY_LOGGED_IN` is `on`, when the log in page opens on the phone step, then a "Stay logged in for 30 days" checkbox shows unchecked (`auth-pages` test)
- [ ] Given the flag is `off` or missing, when the log in page opens, then no checkbox shows and the web never calls `refreshWebSession` on open (`auth-pages` + `web-session` tests)
- [ ] Given the shared app config, when `EXPO_PUBLIC_WEB_STAY_LOGGED_IN` is missing it reads as off, `on`/`off` parse, anything else is refused naming the key (`app-config` test); the repo's `apps/web/public/config.json` sets `off` until B107 forwards the routes (`config` test)
- [ ] Given the log in page opened again after a log out, when it shows, then the checkbox is unchecked again (`auth-pages` test)
- [ ] Given the box is off, when the code is accepted, then the session is written only to the tab's `sessionStorage` (B97), `startWebSession` is never called and nothing is written to `localStorage` (`supabase-auth-client` / `web-session` tests with stub storages and fetch)
- [ ] Given the box is on, when the code is accepted, then `startWebSession` is called once with the new access token as `Authorization: Bearer`, the new refresh token in the body and the header `x-jovi-web: 1`, and afterwards no refresh token is in `sessionStorage`, `localStorage` or the supabase-js client (`web-session` test)
- [ ] Given the box is on and `startWebSession` fails, when the code is accepted, then the person is still signed in, tab-only as with the box off (`web-session` test)
- [ ] Given every word and color on the log in page, then the checkbox text comes from `t()` and its colors from `tokens.css` variables (existing B96 test covers the new key)

## Remembered session on the web

- [ ] Given a remembered session, when the web keeps it, then only the access token is in memory and it asks `refreshWebSession` 60 s before `expiresAt` (`web-session` test, fake clock)
- [ ] Given no tab session, when the web opens and `refreshWebSession` answers 200, then the person is signed in without the log in page (`web-session` + `AuthGate` test)
- [ ] Given no tab session, when the web opens and `refreshWebSession` answers 422, then the log in page shows (`web-session` test)
- [ ] Given a remembered session, when a timed refresh fails (503 or network), then it is tried again in 30 s (`web-session` test, fake clock)
- [ ] Given a remembered session, when a timed refresh answers 422, then no more timed refreshes run (`web-session` test, fake clock)
- [ ] Given no tab session, when the web opens and `refreshWebSession` fails (503), then the log in page shows and the first session read 30 s later asks again (changed by B163, `2026-12-15-0555-web-session-hardening`); after a 422 it does not ask again (`web-session` test)
- [ ] Given a remembered session, when the access token changes, then Realtime gets the new token (`supabase-auth-client` test, fake client)
- [ ] Given a remembered session, when the person taps Log out, then `endWebSession` is called, memory is cleared and the log in page shows (`web-session` test)
- [ ] Given a remembered session, when Log out answers 503, then the person stays signed in and the retry error shows (`web-session` test, and `auth-pages` dom test: `role=alert` with `t("logOut.failed")`)
- [ ] Given a remembered session, when the API answers 401 for the current token, then `refreshWebSession` is tried once first; on 200 the call is retried with the new token and the person stays signed in (`web-session` test)
- [ ] Given a remembered session, when the API answers 401 and that one refresh answers 422, then `endWebSession` is called and the log in page shows; no second refresh is tried (`web-session` test)
- [ ] Given a remembered session, when the API answers 401 and that one refresh fails (503, 429 or network), then the first 401 is answered, the session is kept and `endWebSession` is not called (`web-session` test)
- [ ] Given the Vite dev server, when the web calls `/auth/web-session/*`, then it is forwarded to the API on the same origin (`vite.config` test reads `server.proxy`)

## Start (API route tests with the fake session port and a fixed clock)

- [ ] Given a fresh access and refresh token of one session, when `POST /auth/web-session` runs, then it answers 200 `{ accessToken, expiresAt }` with no refresh token in the body, and the port rotated the token (the sent one is now used)
- [ ] Given a fresh refresh token, when start answers, then `Set-Cookie` is `__Host-jovi_web_session=<the new token>` with `HttpOnly`, `Secure`, `SameSite=Strict`, `Path=/`, no `Domain` and `Max-Age` equal to the seconds until `not_after`; a cleared cookie uses the same name and `Path=/` with `Max-Age=0`
- [ ] Given a session logged in 10 days ago, when start runs, then `not_after` is log in + 30 days and `Max-Age` is 20 days
- [ ] Given start runs, then `remember_web_session` is called before the port's `refresh` (call order recorded by the fakes)
- [ ] Given no bearer, a bad bearer or one without a `session_id` claim, when start runs, then it answers 422 `session_invalid`, the port's `refresh` is never called and the body token still works in the fake
- [ ] Given `remember_web_session` answers null (no such session for that user) or the database is busy, when start runs, then it answers 422 or 503 `database_busy`, sets no cookie and the body refresh token is still unused in the fake (the tab-only session keeps working)
- [ ] Given an unknown, used or ended refresh token, when start runs, then it answers 422 `session_invalid` and sets no cookie
- [ ] Given a refresh token of a different session than the bearer's, when start runs, then the rotated session is logged out through the port, it answers 422 and sets no cookie
- [ ] Given Supabase Auth is down, when start runs, then it answers 503 `auth_unavailable` and sets no cookie
- [ ] Given no `x-jovi-web` header, when any of the three routes runs, then it answers 403 `web_header_missing` and the port is never called
- [ ] Given 30 calls from one address in 10 minutes, when the 31st comes, then it answers 429 `rate_limited`
- [ ] Given any answer or error of the three routes, when the log lines and error reports are read, then no refresh or access token is in them, and no `Cookie`, `Set-Cookie` or `Authorization` header value is logged (route test with a captured logger and Sentry stub)
- [ ] Given a start body that fails the zod check (empty, too long, wrong type), when start runs, then it answers 422 and the answer and logs never echo the sent value (route test)

## Rotation and reuse (Supabase setting + route tests)

- [ ] Given `infra/terraform/modules/supabase-project/main.tf`, when its auth settings are read, then `refresh_token_rotation_enabled = true` and `security_refresh_token_reuse_interval = 10` (api config test, like the Terraform env name tests)
- [ ] Given a remembered session, when `POST /auth/web-session/refresh` runs, then it answers a new access token and `Set-Cookie` holds a new refresh token, different from the one sent
- [ ] Given a cookie token that was already used (the port answers `ended`), when refresh runs, then it answers 422 `session_invalid` and the cookie is cleared (`Max-Age=0`)
- [ ] Given the Supabase session adapter, when the token endpoint answers 4xx for a refresh, then it answers `ended`; when it answers 5xx or the network fails, then it throws unavailable (`auth-session` adapter test with fetch stub)
- [ ] Given the Supabase session adapter, when `logOut(accessToken)` runs, then it calls `POST /auth/v1/logout?scope=local` with that bearer; 2xx, 401, 403 and 404 answer done; 5xx or network throw unavailable (`auth-session` adapter test with fetch stub)
- [ ] Given the bearer verifier, when an access token has a `session_id` claim, then `Caller.sessionId` holds it; without one it is absent and `/v1` calls work as before (`token` test)
- [ ] Given no cookie, when refresh runs, then it answers 422 `session_invalid` and the port is never called

## Once rotated, never drop the token (route tests with the fakes)

- [ ] Given refresh rotated the token and `web_session_ends_at` fails (database busy), when refresh answers, then it is 503 `database_busy` and `Set-Cookie` holds the new token with `Max-Age` 3600
- [ ] Given log out rotated the token and the port's `logOut` fails (auth down), when log out answers, then it is 503 `auth_unavailable` and `Set-Cookie` holds the new token with `Max-Age` 3600
- [ ] Given refresh or log out where the port's `refresh` itself fails (auth down), then it answers 503 `auth_unavailable` and sets no cookie (the old token was not used)
- [ ] Given refresh must end a session (never remembered or past) and the port's `logOut` fails, then it still clears the cookie and answers 422, and logs the failure without a token

## 30 days hard limit (pgTAP `supabase/tests/web_sessions.sql` + route tests)

- [ ] Given a session created at T, when `identity.remember_web_session` runs, then `auth.sessions.not_after` is T + 720 hours (30 days, never moved by DST) and the function answers it
- [ ] Given a remembered session, when `identity.remember_web_session` runs again, then `not_after` does not move
- [ ] Given another user's session id, when `identity.remember_web_session` runs, then it answers null and changes nothing
- [ ] Given `anon` or `authenticated`, when they call either of the two functions, then they are refused with SQLSTATE 42501 (only `jovi_api` may run them)
- [ ] Given a session never remembered or already deleted, when `identity.web_session_ends_at` runs, then it answers null
- [ ] Given another user's id, when `identity.web_session_ends_at(session_id, user_id)` runs, then it answers null
- [ ] Given a remembered session whose `not_after` is past, when refresh runs, then it answers 422 `session_invalid`, ends the session (the port's `logOut` with the new access token) and clears the cookie, even when the port would still refresh it
- [ ] Given a session that was never remembered (`web_session_ends_at` null: a tab session's token in the cookie), when refresh runs, then it answers 422 `session_invalid`, ends that session through the port's `logOut` (the safer answer) and clears the cookie; other sessions of the person stay
- [ ] Given a remembered session, when refresh runs on day 29, then `Max-Age` is the time left to day 30, never 30 days again (no sliding)
- [ ] Given the migration, then both functions are `plpgsql` (a missing `auth.sessions.not_after` fails the call, so start answers an error, not the migration) (pgTAP reads `pg_proc.prolang`)
- Not tested in CI (no GoTrue there, see `shape.md` "Test gap"): GoTrue refusing a refresh past `not_after`, real rotation and reuse, and `logout?scope=local`. Checked by hand on `supabase start` and on the first hosted project before B107 turns the flag on (`tasks.md` hosted checks)

## Log out ends it on the server

- [ ] Given a remembered session, when `POST /auth/web-session/log-out` runs, then the port rotates the cookie token once and calls `logOut` with the new access token for that session, it answers 204 and the cookie is cleared (route test with the fake)
- [ ] Given the migration, then no function of it deletes or updates any `auth` table other than `auth.sessions.not_after` (pgTAP: only `remember_web_session` and `web_session_ends_at` are new, no `end_web_session`)
- [ ] Given the fake session port, when `logOut` runs for one session, then that session's tokens stop refreshing and the person's other sessions still refresh (fake test, modelling GoTrue `scope=local`)
- [ ] Given a logged out session, when its old cookie token is sent to refresh, then it answers 422 `session_invalid` (route test with the fake)
- [ ] Given no cookie or an already ended session, when log out runs, then it answers 204 and clears the cookie
- [ ] Given Supabase Auth is down, when log out runs, then it answers 503 `auth_unavailable` and keeps the cookie

## Disable ends it

- [ ] Given a tech with a remembered session and no other active business, when `identity.disable_member` runs, then the session is gone and `identity.web_session_ends_at` answers null (pgTAP)
- [ ] Given a disabled person's cookie, when refresh runs, then it answers 422 `session_invalid` and clears the cookie (route test: the fake answers `ended`)

## Permissions

- The three routes are public and name no business (`noBusinessCheck`): the refresh token or
  the HttpOnly cookie proves the person, and Supabase's token hook builds the access token's
  `businesses` claim as for any session. Owner vs tech on the web stays display only (B97); the
  API checks every `/v1` call per business as before (existing tests)
- Business A vs B: no business data is read or written; the definer functions touch only the
  given session, and a session id of another user changes nothing (pgTAP line above)

## Out of scope

- Hosting `/auth/web-session/*` on the web's origin when deployed, the flag on, `trustedProxyCount` 2 and the hosted `not_after` check: B107
- GoTrue's per-IP refresh limit turning global behind the API, and the 10 s reuse window: written down in `shape.md`, no test
- `remember` in the API password log in body: B134
- A message when "stay logged in" could not be set up; devices list, log out everywhere (B44);
  session expired modal; the phone app
