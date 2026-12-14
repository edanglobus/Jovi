# Shape: SMS code login with limits and real client IP (B42)

## Scope

Login spec `2026-12-13-0840-login` (task 3) and ADR 0015: the API, not Supabase phone OTP, owns
the SMS code and every counter. This slice adds the two API routes, the limits, the real client
IP for all routes, and the `SessionMinter` port (fake + Supabase adapter) that turns a right code
into a normal Supabase session. SMS goes through the existing SMS port; only the fake exists, so
no real SMS is sent (B31). The phone and web screens keep calling Supabase phone OTP until a
follow-up item moves them to these routes (see Out of scope).

## Routes (contract first, ADR 0012)

Both are `public`, so they live outside `/v1` (auth runs on all of `/v1`), tag `identity`.
`limitBody()` also runs on `/auth/*` (256 KiB, 413 `body_too_large`).

1. `POST /auth/sms-codes`, id `sendSmsCode`. Body `{ phone }` (`phoneSchema` from `@jovi/shared`,
   parsed to E.164). Answer **202** `{ resendAfterSeconds: 30, expiresInSeconds: 600 }`, the same
   for a phone with or without an account (no lookup happens here). Errors:
   - 429 `resend_too_soon`: a code went to this phone less than 30 s ago
   - 429 `rate_limited`: 5 codes to this phone or 20 from this address in the last hour, or 500
     codes today (UTC day) for everyone
2. `POST /auth/sms-codes/verify`, id `verifySmsCode`. Body `{ phone, code }` (code: exactly 6
   digits). Answer **200** `{ session: { accessToken, refreshToken, expiresAt } }` (`expiresAt`
   ISO UTC; the client hands the session to `supabase.auth.setSession`). Errors:
   - 422 `code_invalid`: wrong, expired, used, replaced or out of tries, or no code was sent. One
     code and one message ("The code is wrong or expired. Ask for a new code"), so nobody learns
     which, or whether the phone has an account
   - 429 `rate_limited`: 20 verify calls from this address in 15 minutes (cheap guard against
     trying one code on many phones; autopilot, follows the login spec's per-IP limits)
   - 503 `auth_unavailable`: Supabase Auth unreachable or not configured; the code is not spent,
     the person can retry. `RouteError.status` gains `503` for this (`contract/route.ts`)

## Rules (from the login spec and ADR 0015 unless marked autopilot)

- **Code**: 6 random digits (`crypto.randomInt`), valid 10 minutes, resend after 30 s. A new code
  replaces the phone's earlier unused codes, so only the newest works (autopilot: keeps guessing
  at 5 tries per live code)
- **Tries**: at most 5 wrong tries per code; the 5th wrong try spends it. Compared in constant time
- **Send limits**: 5 codes per phone per hour, 20 per client IP per hour, 500 per UTC day for all
  phones. Checked in this order: IP, phone, day, resend. A refused call sends and stores nothing,
  so a blocked address never spends a phone's sends
- **Exact across instances**: limits live in the database (shared by all Cloud Run instances,
  unlike the in-memory B52 limiter). A send takes one transaction-scoped advisory lock, so two
  calls at once cannot both pass a cap
- **Daily cap alert**: the send that reaches 500 for the day reports `sms_daily_cap_reached`
  through `ErrorReporter` (Sentry) and logs at `error`; refused sends after it log at `warn`. Edan
  raises the cap by hand (login spec trade-off 3)
- **Caps are constants** in the identity module (`SMS_CODE_*`), not config and not plan rows: an
  abuse and cost guard for everyone, not something a plan sells (`global/config.md`)
- **Real client IP** (`platform/http/client-ip.ts`, every route): `TRUSTED_PROXY_COUNT` (required,
  integer 0 to 5; the API does not start without it). Cloud Run alone is 1 (its front end appends
  the real peer), 2 behind a load balancer. With N >= 1 the client is the Nth `X-Forwarded-For`
  entry from the end; earlier entries are never read. Header missing or shorter than N: the shared
  key `unknown`, never the socket. N = 0 (local dev only): the socket address, else `unknown`.
  The SMS limits count `unknown` like any address, never skip it. B52's join limit keeps its rule
  (no IP limit for `unknown`; its per-user limit still applies)
- **Nothing raw is stored or logged**: phone, IP and code are kept only as HMAC-SHA256 with
  `LIMITS_HMAC_SECRET` (required, at least 32 characters, secret store; B37's lockout counters
  will use the same secret). Logs carry the limit name, never the phone, IP or code. Only the SMS
  port gets the raw phone and the text
- **Old rows**: each send deletes code and verify rows older than 2 days (the longest window is
  one day), so no scheduled job is needed and random phones cannot pile up
- **Right code**: in one transaction the code row is locked (`for update`) and checked, the user
  is found by phone or created, the session is minted, and only then the code is marked used. If
  minting fails, the transaction rolls back: the code and its tries are unchanged (503)
- **Same work for every phone**: send does no account lookup; verify looks the user up only after
  a right code
- **Text**: `Your Jovi code is 123456. It expires in 10 minutes.` (built in the identity module;
  the code leaves it only through the SMS port)
- **Database calls** use `db.asSystem` (no caller yet) and only call `security definer`
  functions: `jovi_api` has no table access (ADR 0014)

## SessionMinter port (`apps/api/src/integrations/auth-session`)

ADR 0015 hard requirements, each an acceptance line:

- `ensurePhoneUser(phone) -> userId`: admin create user with the phone, `phone_confirm`, a
  placeholder email `<random uuid>@login.invalid` and `email_confirm`, then stores the placeholder
  in `identity.login_emails`. Idempotent on phone: a "phone exists" answer re-reads the id from
  `identity.users`. A user with no placeholder yet (made by Supabase phone OTP before this slice)
  gets one through one admin update. A crash between the `auth` row and `login_emails` is repaired
  on the next login the same way
- `mint(userId) -> session`: takes no email. Reads `GET /admin/users/{id}`, fails closed when the
  user is missing, refuses and alerts when the email is not the placeholder stored in
  `identity.login_emails`. Then `generate_link` (magiclink) and at once `verify` with the
  `hashed_token`. `hashed_token`, `email_otp` and `action_link` are never returned, stored or
  logged, also not in errors
- Uses `SUPABASE_URL` and `SUPABASE_SECRET_KEY` (new, optional, secret store). Missing either,
  or a key not starting with `sb_secret_` (a legacy service_role JWT): the unavailable minter, so
  verify answers 503 (deny by default). Config accepts any value; the API still starts
- Fake (`createFakeSessionMinter`) for tests and local dev. Every mint logs `session.minted` at
  `info` with user id and method `sms_code`, no other values

## Data (one migration, schema `identity`)

- `identity.sms_codes`: `id`, `phone_hmac`, `ip_hmac`, `code_hmac`, `wrong_tries` (0 to 5),
  `created_at`, `expires_at`, `used_at`, `replaced_at`. Indexes `(phone_hmac, created_at)`,
  `(ip_hmac, created_at)`, `(created_at)`
- `identity.sms_verify_attempts`: `ip_hmac`, `at`; index `(ip_hmac, at)`
- `identity.login_emails`: `user_id` (pk, references `auth.users`: a person who only logged in
  has no `identity.users` row yet), `email` (unique, must end with `@login.invalid`), `created_at`
- All three are global on purpose (no `business_id`, like B37's `login_attempts`): RLS on, no
  policy and no table grant to anyone (like `identity.invites`). `jovi_api` reads and writes them
  only through `security definer` functions with `search_path = ''`, granted execute to
  `jovi_api` only (ADR 0014, `business_isolation.sql`). Added to the exceptions list in
  `standards/database/rls.md`
- Definer functions for the store: `sms_delete_old`, `sms_send_counts`, `sms_add_code` (each
  takes the one send advisory lock first), `sms_newest_code` (`for update`), `sms_add_wrong_try`,
  `sms_mark_used`, `sms_try_verify_call` (per-address advisory lock), `login_email_of`,
  `save_login_email`
- Definer function `identity.user_id_by_phone(phone)` for `jovi_api`: returns only the id of a
  live user (from `auth.users`, not removed in `identity.users`), no other column
- Definer function `identity.phone_is_removed(phone)` for `jovi_api`: true when only removed
  people hold the phone, so `ensurePhoneUser` makes no user and verify answers `code_invalid`

## Config and infra

- New: `TRUSTED_PROXY_COUNT` (required), `LIMITS_HMAC_SECRET` (required, secret),
  `SUPABASE_SECRET_KEY` (optional, secret). Schema, `.env.example` (safe local values) and
  Terraform (`env` / `secret_env`) in the same PR (`global/config.md`). `infra/README.md` gets the
  rotation note for both secrets (rotating `LIMITS_HMAC_SECRET` resets live counters, at most one
  day of them; rotate off-hours)

## Touches

`apps/api/src/modules/identity`, `apps/api/src/integrations/auth-session`,
`apps/api/src/platform/http`, `apps/api/src/platform/config.ts`, `apps/api/src/app.ts`,
`packages/shared/src/contract` (identity routes, `route.ts`), `supabase/migrations` (new),
`supabase/tests/sms_codes.sql`, `infra/terraform`, `.env.example`. Tables: `identity.sms_codes`,
`identity.sms_verify_attempts`, `identity.login_emails` (all new)

## Out of scope

- Moving the phone (`apps/mobile`) and web (`apps/web`) log in screens from Supabase phone OTP to
  these routes through a new `AuthClient` adapter in `@jovi/shared` (follow-up backlog row). Until
  then the dev project keeps its phone provider on with fake numbers only (ADR 0015)
- Real SMS provider and hosted Supabase checks (B31): providers off, signup off, `/otp` smoke
  test, hosted mint limits
- Forgot-password codes (B37 reuses these tables and limits with a `purpose`)
- Password login, lockout, usernames (B37)
- An audit-log row per login and "new device login" (product-spec 8.6): `audit.record` needs a
  `business_id` and a login has none. Needs a decision (Open questions); this slice logs
  `session.minted` instead
- What a removed person (`identity.users.deleted_at` set) gets on a right code: no session is made
  in any case (the lookup sees live users only); the answer waits for Edan (Open questions)
- Clearing a phone's limit from the app (Edan deletes rows by hand, login spec trade-off 2)
- `Retry-After` header, CAPTCHA (V1)

## Open questions for Edan

- Where does a login with no business go in the audit log (ADR 0015 "every mint audited",
  product-spec 8.6 "new device login")? A global `audit.logins` table, or one row in each business
  the person belongs to?
- A removed person who asks for a code: they get a code, then `code_invalid`. Is that right, or
  should they get a clear "your access was removed"?
