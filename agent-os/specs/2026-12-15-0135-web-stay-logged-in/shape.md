# Shape: Web "Stay logged in for 30 days" (B118)

## Scope

Edan's decision on issue 111 (2026-12-14): owners may stay logged in on the owner web for 30
days through an optional checkbox, **off by default**. With the box off the session stays
tab-only exactly as B97 built it (memory + the tab's `sessionStorage`). This slice adds the box
and the remembered session, with the security rules of the decision written down and tested.

Security design review (2026-12-15, "Design OK: yes") added nine points; each is folded in below
and listed with its acceptance lines under "Review points".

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
   cookie, **or ends the session on purpose** (rule "once rotated" below). A token used twice
   (more than 10 s apart) makes Supabase end the whole session, and the API answers 422
   `session_invalid` and clears the cookie. Known gap: inside the 10 s reuse window Supabase
   answers a reused token with the same new token, so a thief who replays a copied token within
   10 s of the person's own refresh keeps a working token (Supabase behavior, not ours to change;
   the cookie is HttpOnly, so copying it needs more than an XSS)
3. **30 days is a hard limit from log in, no sliding.** The server marks a remembered session by
   setting `auth.sessions.not_after = created_at + 30 days` (the session's `created_at` is the log
   in; rotation keeps the same session). Supabase Auth refuses to refresh a session past its
   `not_after` (GoTrue `Session.CheckValidity`, free plan; it does not need the Pro-plan
   time-box). Only the API writes it, through a definer function granted only to `jovi_api`, and
   it can only move earlier, never later (`least`). The API also checks it on every refresh
   (belt and braces, and testable without GoTrue). The cookie's `Max-Age` ends at the same time.
   Even a copied cookie used straight against Supabase stops at day 30. `not_after` is an
   **undocumented GoTrue column**: see "Hosted check before B107"
4. **Log out ends it on the server.** `POST /auth/web-session/log-out` rotates the cookie token
   once (to get a fresh access token for that session), then calls Supabase Auth
   `POST /auth/v1/logout?scope=local` with that access token, which ends that one session and
   its refresh tokens, and clears the cookie. The API never deletes `auth.*` rows itself:
   `not_after` is its only write into `auth`. If Supabase Auth can't be reached it answers 503,
   sets the cookie again (with the rotated token, see "once rotated") and the web stays signed
   in with an error, so the person never thinks they logged out when they did not
5. **Disabling a tech or owner ends remembered sessions like any other.** A remembered session is
   a normal Supabase session, so `identity.disable_member` (and removing a person, B46) deletes
   it with the rest. The next refresh answers 422 `session_invalid` and clears the cookie. When B117 changes who
   is signed out (only with no other active business), remembered sessions follow it unchanged

### Once rotated, never drop the token silently

After `refresh()` succeeded the old cookie token is used up; only the new one works. So every
later step of that call either **sets the cookie to the new token** or **ends the session on
purpose** (`logOut`); it never answers an error that leaves the person with a dead cookie and a
live token nobody holds:

- refresh: `web_session_ends_at` fails (database busy) -> 503 `database_busy` **with** `Set-Cookie`
  of the new token. `Max-Age` is 1 hour (enough for the web's retry; the next good refresh sets
  the real time left), never more than the 30-day cap
- refresh: ends at null (never remembered) or past -> `logOut(new access token)`, clear cookie,
  422. If that `logOut` fails, still clear the cookie and answer 422: the new token was never sent
  anywhere, so no one holds it, and the error is logged (no token)
- log out: `logOut` fails (auth down) -> 503 `auth_unavailable` **with** `Set-Cookie` of the new
  token (`Max-Age` 1 hour, as above)
- start: the rotated session does not match the bearer's session (another session's refresh
  token) -> `logOut(new access token)` for the rotated one, no cookie, 422

## Design

1. **Contract** (`packages/shared/src/contract/identity.ts`, written in this spec): three public
   routes under `/auth/web-session`, outside `/v1` (the contract allows no bearer scheme outside
   `/v1`; start reads `Authorization` itself, the cookie proves the person on the other two):

   | id                  | method, path                     | sends                                                | answer                                        | errors                                                                                                           |
   | ------------------- | -------------------------------- | ---------------------------------------------------- | --------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
   | `startWebSession`   | `POST /auth/web-session`         | `Authorization: Bearer <access>`, `{ refreshToken }` | 200 `{ accessToken, expiresAt }` + cookie     | 422 `session_invalid`, 403 `web_header_missing`, 429 `rate_limited`, 503 `auth_unavailable`, 503 `database_busy` |
   | `refreshWebSession` | `POST /auth/web-session/refresh` | cookie                                               | 200 `{ accessToken, expiresAt }` + new cookie | same as start (422 clears the cookie; a 503 after rotation sets the new cookie)                                  |
   | `endWebSession`     | `POST /auth/web-session/log-out` | cookie                                               | 204, cookie cleared                           | 403, 429, 503 `auth_unavailable` (cookie keeps a working token; no database step)                                |

   The answer never holds a refresh token. `WEB_SESSION_HEADER` (`x-jovi-web: 1`) is required on
   all three (403 without it): a cross-site form can't send it and a cross-site script can't
   without CORS, which these routes never allow. A body that fails the zod check answers the
   usual 422 without echoing any input
2. **Cookie**: `__Host-jovi_web_session=<refresh token>; HttpOnly; Secure; SameSite=Strict;
   Path=/; Max-Age=<seconds until not_after>`, **no `Domain`**. The `__Host-` prefix makes the
   browser refuse the cookie unless it is Secure, `Path=/` and has no Domain, so a sibling
   subdomain can't plant (fix) one for us. Cleared with the same name, `Path=/`, `Max-Age=0`. With
   `Path=/` the browser also sends it on the web's other requests; only the three
   `/auth/web-session` routes read it, and no log line holds a `Cookie` or `Set-Cookie` header.
   The token never goes into a log line, error, Sentry event or answer body
3. **Same origin**: the web calls these routes on its own origin (relative `/auth/web-session/*`),
   so the cookie is first-party and `SameSite=Strict` holds (`*.run.app` names are different
   sites, a cross-site cookie would be blocked by Safari and Firefox). Local dev: the Vite dev
   server forwards `/auth/web-session` to the API (`vite.config.ts` `server.proxy`). Hosted: the
   web hosting item (B107) must forward `/auth/web-session/*` to the API on the web's origin
   (load balancer path rule or hosting rewrite). Until then the box stays hidden there (item 9)
4. **API, identity module**: `application/web-sessions.ts` (start, refresh, end; clock injected),
   `adapters/http/web-sessions.routes.ts` (header check, bearer read on start, cookie read and
   write with `hono/cookie`, in-memory limiter per address from `platform/rate-limit.ts`: 30
   calls per 10 minutes), `adapters/db` calls of the definer functions through `db.asSystem`.
   Start checks the bearer with the app's `TokenVerifier`; `Caller` gains an optional
   `sessionId` read from the token's `session_id` claim (`platform/http/token.ts`, the verifier
   only; `/v1` routes ignore it). The session port (`integrations/auth-session`, already passed
   to identity, so `app.ts` does not change) gains:
   - `refresh(refreshToken)`: Supabase `POST /auth/v1/token?grant_type=refresh_token`, answering
     `{ session, userId, sessionId }` (read from the new access token that Supabase just sent
     over TLS), `ended` for a 4xx (unknown, used, revoked, past `not_after`), throwing
     `LoginUnavailable`-style for 429, 5xx or network (a GoTrue rate limit, shared by all web
     users behind the API, must not clear anyone's cookie)
   - `logOut(accessToken)`: Supabase `POST /auth/v1/logout?scope=local` with that bearer; 2xx,
     401, 403 or 404 (already gone) answer done; 5xx or network throw unavailable
     The fake keeps sessions in memory and models rotation, reuse, `not_after` and log out
5. **Database** (new migration, no new table): definer functions in `plpgsql` (so a missing
   `not_after` column fails the call, not the migration), granted only to `jovi_api`, no caller
   check (no caller yet, like the SMS login functions):
   - `identity.remember_web_session(session_id uuid, user_id uuid) returns timestamptz`: sets
     `not_after = least(coalesce(not_after, 'infinity'), created_at + interval '30 days')` on that
     user's session, answers it; null when there is no such session
   - `identity.web_session_ends_at(session_id uuid, user_id uuid) returns timestamptz`: that
     user's session's `not_after`; null when the session is gone, not theirs or never remembered.
     The cap is `interval '720 hours'` (not `'30 days'`, which follows the time zone across DST)
     No delete function: log out goes through GoTrue (rule 4). `scripts/db/supabase-stub.sql` gets
     `auth.sessions.not_after timestamptz`. The new functions join the list in
     `tests/business_isolation.sql`
6. **API flows** (order matters: nothing is used up before the step that can fail without harm)
   - start: header, limit; bearer missing or bad -> 422 (keys unreachable -> 503); bearer gives
     `userId`, `sessionId` (no `session_id` claim -> 422); **`remember_web_session(sessionId,
     userId)` first** -> null -> 422, database busy -> 503: in both the page's refresh token is
     still unused and the tab-only session keeps working; **then** `refresh(body token)`: ended ->
     422, auth down -> 503 (the session now has a 30-day cap, harmless: it is the person's own
     tab session); rotated `sessionId` or `userId` differs from the bearer's -> `logOut` it, 422;
     else set the cookie with the new token, `Max-Age` to `not_after`, answer the access token
   - refresh: header, limit; no cookie -> 422; `refresh(cookie)`; ended -> 422 + clear cookie;
     auth down -> 503, cookie untouched (not rotated); then `web_session_ends_at(sessionId, userId)`:
     database busy -> 503 + new cookie (1 hour); null (never remembered, safer to end) or past ->
     `logOut`, 422 + clear cookie; else set the new cookie, answer the access token
   - log out: header, limit; no cookie -> 204; `refresh(cookie)`; ended -> clear cookie, 204;
     auth down -> 503, cookie untouched; else `logOut(new access token)`: done -> clear cookie,
     204; auth down -> 503 + new cookie (1 hour)
7. **Web** (`apps/web/src/features/auth/`):
   - Log in page: a "Stay logged in for 30 days" checkbox, **unchecked** every time the page
     opens, on the phone step under the number (the design puts it under the password on the
     Email or username tab; B134 moves it there with the same component). Its value is read
     when the code is accepted. **Shown only when the config flag is on** (item 9)
   - Box off: the B97 path, unchanged (tab storage, supabase-js refreshes)
   - Box on: the code is checked with supabase-js storage held in memory, so the session never
     touches the tab; start ok forgets it (no `signOut`), start failed moves it to the tab
   - A timed refresh that answers 422 stops the timer; the next API 401 tries once more, then
     calls `endWebSession` and log in shows (a failed one, 503 or network, retries in 30 s)
   - Refresh on open that fails (503, network) shows log in but is not kept as the answer: the
     next session read (or a reload) asks again. A 422 on open is kept for the page
   - Box on: right after the code is accepted the web calls `startWebSession` with the new
     access token as bearer and the new refresh token in the body, then forgets the whole
     supabase-js session (memory only client, no `storage` write, `autoRefreshToken` off, never
     `signOut` on it, which would end the session). From then on a small `web-session.ts` keeps
     the access token in memory, asks `refreshWebSession` 60 s before `expiresAt`, and hands the
     token to Realtime (`realtime.setAuth`). If start fails the log in finishes tab-only (never
     more persistence than asked); thanks to the start order the tab's token still works.
     How `autoRefreshToken` is stopped before supabase-js takes the session and started again
     on tab-only: B277 `2026-12-19-0820-web-stay-logged-in-refresh`
   - Opening the web with no tab session (and the flag on): one `refreshWebSession` call; 200
     signs in (remembered), 422 shows log in. Log out in remembered mode calls `endWebSession`,
     then clears memory; a 503 keeps the person signed in and shows the retry error
   - A 401 from the API in remembered mode: **one** `refreshWebSession` first (the access token
     may just be stale); 200 retries with the new token; 422 (ended) calls `endWebSession` and
     shows log in; a failed one (503, 429, network) answers the first 401 and keeps the session
   - `supabase-auth-client.ts` stays the only supabase-js importer; the cookie calls go through
     the shared typed client with a same-origin base and the header
8. **Works for both log in ways**: start takes any fresh Supabase access and refresh token pair,
   so the phone code (supabase-js `verifyOtp`, today) and the API's password log in of B134 (ADR
   0020, which answers a `loginSession`) both hand it over the same way
9. **Config flag** `EXPO_PUBLIC_WEB_STAY_LOGGED_IN` (`on` | `off`, optional, **default off**) in
   the shared app config (`packages/shared/src/config/app-config.ts`, like
   `EXPO_PUBLIC_EMAIL_LOGIN`), read from the web's `/config.json`. `on` means "this origin
   forwards `/auth/web-session/*` to the API". Off: no checkbox and no `refreshWebSession` on
   open, so a hosted build never shows a box that does nothing. The repo's
   `apps/web/public/config.json` sets `off` too (a build ships it), even though the Vite proxy
   serves the path locally; set it to `on` by hand to try it. B107 turns it on for hosted
   environments only after the forward and the hosted check below

## Notes for B107 (not this PR)

- **Hosted check before turning the flag on**: on the first hosted project confirm that
  `auth.sessions.not_after` exists, that GoTrue refuses a refresh past it, and that the function
  owner may update `auth.sessions`. It is an undocumented GoTrue column; if it is missing the
  definer functions fail and start answers 503 `database_busy` (fails safe: nothing used up,
  tab-only works). If GoTrue stopped enforcing it, the API's own check still stops our refresh
  route at day 30, but a copied cookie used straight against Supabase would not stop
- **Rate limits**: every refresh now comes from the API's address, so GoTrue's per-IP refresh
  limit becomes one shared limit for all web users. Fine for a 2-3 tech pilot; watch it, and
  keep our own per-address limit (30 per 10 minutes) as the real per-person guard
- **Client address**: behind the load balancer that forwards `/auth/web-session/*`, B107 must set
  `trustedProxyCount` (`platform/http/client-ip.ts`, `TRUSTED_PROXY_COUNT`) to 2, or the limiter
  keys every caller on the load balancer's address
- Forward `/auth/web-session/*` on the web origin; set `EXPO_PUBLIC_WEB_STAY_LOGGED_IN=on`

## Test gap: no GoTrue in CI

CI's `db` job is plain Postgres with `scripts/db/supabase-stub.sql`, not the `supabase start`
stack, and the API tests use the fake session port. So GoTrue's own `not_after` refusal, rotation
and reuse, and `logout?scope=local` are tested only through the fake and the Terraform pin. A
`supabase start` run in CI (Docker, GoTrue) is not added here: it is a CI change for all items.
The manual check on `supabase start` (steps in `tasks.md`) is done once before B107 turns the
flag on.

## Review points (security design review, 2026-12-15) and where each is tested

1. `__Host-` cookie, `Path=/`, no Domain: Design 2; acceptance "Start" (Set-Cookie line)
2. Start order (bearer, remember first, then rotate): Design 6; acceptance "Start" order lines
3. Once rotated, set the cookie or end on purpose: section above; acceptance "Once rotated"
4. Log out through GoTrue `logout?scope=local`: rule 4; acceptance "Log out" + adapter line
5. `not_after` hosted check, fail safe, test gap: "Notes for B107", "Test gap"; acceptance "30 days"
6. No token in logs, also `Set-Cookie` and the zod 422: Design 1-2; acceptance "Start" logs line
7. Global GoTrue limit, 10 s window, `trustedProxyCount`: rule 2, "Notes for B107" (no test)
8. Never remembered -> refresh ends it: Design 6; acceptance "30 days" line
9. Box hidden unless the flag; 401 tries one refresh: Design 7, 9; acceptance "Log in page",
   "Remembered session"

## Decisions (small, reversible, autopilot)

- **HttpOnly cookie over `localStorage`**: issue 111 asks for the safer store if one fits; one
  does, at the cost of three small API routes and a same-origin path. Security-reviewer checks it
- **`auth.sessions.not_after` as the trusted marker**, not a new table: the marker sits on the
  session itself, Supabase Auth enforces it, only `jovi_api` can set it, and it needs no Pro plan.
  It is the API's only write into `auth`; log out goes through GoTrue's own endpoint
- **Cap from log in, not from ticking**: `created_at` of the auth session, so a session can never
  be stretched past 30 days from the moment the person proved who they are
- **Header + SameSite=Strict + no CORS** as the CSRF guard; no origin config needed
- **Rate limit** in memory per address (30 per 10 minutes); Supabase limits refresh as well
- **No hosted setting change**: rotation and reuse interval are already in Terraform. Not using
  the Pro-plan session time-box
- **Never-remembered session in the cookie is ended**, not left alone: such a cookie was not made
  by start, so ending it is the safer answer

## Routes

`startWebSession`, `refreshWebSession`, `endWebSession` (above). Written in the contract now;
`test-writer` adds them to `identityRoutes` and runs `pnpm contract` with the red tests.

## Out of scope

- Hosting the web with `/auth/web-session/*` forwarded on its origin: B107 (blocked on the dev
  environment), with the flag, `trustedProxyCount` and the hosted check ("Notes for B107").
  Until then the box shows only in local dev
- A CI job on the `supabase start` stack (GoTrue); see "Test gap"
- Turning the box on from the API's password log in in one call (`remember` in the log in body): B134 may add it
- A message when "stay logged in" could not be set up (log in still works tab-only)
- Devices list and "log out everywhere" (Login & security, B44); session expired modal
- Remembered sessions on the phone app (it already keeps its session in secure storage)
- Asking again for the box after 30 days in a different way than the normal log in page

## Why 422, not 401, for `session_invalid`

`RouteError` allows no 401 (401 is the `/v1` auth gate's), and the shared client signs the
person out on any 401. A dead remembered session is a plain "log in again" answer of these
public routes, like `code_invalid` (422) on the SMS verify route.
