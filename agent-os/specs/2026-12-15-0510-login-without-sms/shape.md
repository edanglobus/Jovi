# Shape: Log in without SMS (B130, ADR 0020)

Spec approval: Edan OK'd all six choices on 2026-12-18 (issue #210), with one addition to choice 1:
one login can be the owner of its own business and a tech in other businesses (ADR 0010)

## Security choices Edan must OK

Each has the default this spec is written with. Change one and the matching lines change.

1. **Join proof without a phone code**: the invite link's one-time token (256-bit random, 7
   days, one use) is the proof. Joining needs a signed-in account with a proven email, the
   invite is bound to the first account that uses it, and the team list shows each tech's
   login email so the owner can spot a wrong person and disable them (B29). Other option:
   the owner approves every join (safer if a link leaks, slower to start).
   **Edan, 2026-12-18:** one person, one login, many roles. An invite adds an existing account
   (also an owner of another business) as a tech, with no second account, and a tech can
   still create their own business. `join_invite` and `create_business` already allow both;
   the acceptance lines below keep it that way
2. **Emailed code limits**: 6 digits, valid 10 minutes, at most 5 wrong tries, resend after
   30 s; 5 codes per email address per hour (per purpose since B411), 20 per IP per hour,
   **50 per UTC day for all addresses** with an alert. The Resend free plan sends 100 a day, shared with customer
   emails, so the day cap is lower than the SMS one (500). Trade-off: three IPs at their hourly
   cap can use up the day cap, and then nobody can sign up or reset until the next UTC day;
   the alert tells us, and a reserved share for `password_reset` is the fix if it happens
3. **Neutral answers everywhere**: sign up, forgot password and log in answer the same for a
   known and an unknown email or username. Sign up with an email that already has an account
   sends that address a "you already have an account" email instead of a code, and the API
   answers the same 202. Every wrong, used, expired or never-sent code is one `code_invalid`
4. **Lockout and the way out**: 5 wrong passwords for one typed name in 15 minutes lock it for
   15 minutes (login spec). With no SMS login, the lock message offers "Forgot password". A
   reset by emailed code clears the lock, ends all other sessions and refresh tokens, and
   writes an audit row. Trade-off: anyone can keep a known email locked out of password login;
   the owner gets back in by reset. Accepted for the one-business pilot, re-checked before a
   second business (roadmap V1)
5. **Changing login details**: changing the password needs the current password; changing the
   login email needs the current password and a code sent to the new address, and the old
   address gets a "your login email changed" notice. Both end other sessions (was: a fresh SMS
   code, login spec)
6. **Phone in V0 is contact only**: never a login, never a proof, never a lookup key. Not
   verified, so it is not unique among people (a unique unverified phone would let one person
   block another's number and would tell which phones have accounts). The verified-phone rules
   (B33 unique index, B36 phone = auth phone) are relaxed by a new migration and come back for
   verified phones when SMS login returns (V1)

## Scope

ADR 0020 point 6 and 7: V0 has no SMS. Login is email or username + password (login spec
`2026-12-13-0840-login`, B37); sign up and forgot password prove the email with a one-time
code sent by email; tech invites go from the owner's own phone by the share sheet. This spec
settles what the login spec left to "SMS code" and splits the work into B132, B37, B38, B134.
The password, username, lockout, Argon2, leaked-password and session-minting rules of the login
spec and ADR 0015 stand unless a line here changes them.

## Decisions

### Emailed codes (B132)

- The API owns the code and every counter, like the SMS code (B42, ADR 0015): 6 digits from
  `crypto.randomInt`, only a keyed HMAC stored (`LIMITS_HMAC_SECRET`), compared in constant
  time, a new code replaces the address's earlier unused codes of the same purpose
- **Purpose** on every code: `sign_up`, `password_reset` or `email_change`. A code works only
  for the purpose and the address it was sent for. No emailed code ever logs a person in by
  itself except as the last step of sign up or reset (which also set a password)
- Limits as choice 2, counted per address HMAC and IP HMAC across all purposes
  (changed by B411, `../2026-12-22-2104-email-code-caps/`: the address cap and the resend wait
  count per purpose; the IP and day caps stay shared); checked IP,
  address, day, resend; a refused call stores and sends nothing. Exact across instances (same
  advisory lock idea as B42). Verify calls: 20 per IP per 15 minutes. The send that reaches the
  day cap alerts once (`ErrorReporter`, `email_code_daily_cap_reached`)
- Caps are constants in the identity module (`EMAIL_CODE_*`), not config (`global/config.md`)
- Email address as typed is trimmed and lowercased; nothing else (no dot or "+" folding)
- The email goes through the email port (`integrations/email`, B123), sender `EMAIL_FROM` with
  the name "Jovi" (not a business: these are not customer emails, no unsubscribe link).
  Subject has no code ("Your Jovi code"); the body has the code and "expires in 10 minutes"
- Only the email port sees the raw address and the code; logs hold the limit name only
- Rows older than 2 days are deleted on each send, like B42
- Email send fails after the code is stored: 503 `email_unavailable`, the code stays (one
  constant log message, no address; same idea as B151). A reset and an email change answer the
  same 202 instead, so a failure never shows who has an account (changed by B468,
  `../2026-12-23-0034-forgot-password-same-answer/`, and B510,
  `../2026-12-23-1231-email-change-same-answer/`)

### Sign up (B132)

1. `POST /auth/sign-up/codes { email }` -> 202 `{ resendAfterSeconds, expiresInSeconds }` for
   every address. Free address: a `sign_up` code is sent. Address that already logs in: a
   "you already have an account, log in or reset your password" email, no code. Pending email
   of another person (not verified): treated as free
2. `POST /auth/sign-up { email, code, password, name, phone? }` -> 201 `{ session }`. Order:
   input and password rules first (length, 128 max, leaked check fail closed) with no code try
   spent; then the code (claim, like B42); then create the auth user (placeholder email,
   ADR 0015), the `identity.users` row (name, optional contact phone as E.164) and the proven
   login email, then mint the session. Two sign ups for one address at once: one user. If the
   address got an account between code and sign up: `code_invalid`, nothing made
3. New owner: then creates the business (B07). `create_business` stops asking for a verified
   phone; it needs a live `identity.users` row (every V0 account has a proven email). The
   `phone_not_verified` error stays in the contract for V1 but is not answered in V0

- Username is optional and added later in Me > Login & security (login spec, B37)

### Forgot password (B132 routes, B37 lock and sessions)

1. `POST /auth/password-resets { name }` (email or username) -> 202 for every name. A known
   name with a proven email gets a `password_reset` code to that email, locked or not (reset
   is the way out of a lock); an unknown name gets nothing; send counts never depend on lock
   state; the answer never holds the email or a masked email
2. `POST /auth/password-resets/confirm { name, code, password }` -> 200 `{ session }`: new
   password rules, then the code, then save the Argon2 hash, end every other session and refresh
   token, clear the lockout for that account's names (not the code send or try counts), audit
   row with no values (ADR 0011), mint a session

- A `sign_up` code cannot reset and a `password_reset` code cannot sign up

### Log in (B37, changes to the login spec)

- Same as the login spec: `POST /auth/password-logins { name, password }` -> 200 `{ session }`,
  one neutral 422 `login_failed` (was 401, B37 build) for wrong, unknown and locked. The message offers "Forgot
  password" instead of "log in with a code"
- "Fresh SMS code" before a change becomes choice 5. Adding a username needs the current
  password too
- Lines of the login spec that say "logs in with an SMS code" or "forgot-password SMS code"
  read as the emailed code in V0 (see acceptance)

### Invite by share sheet and join (B38)

- Owner invites in the app as today (`POST /v1/invites`, B08: name, phone, percent). The phone
  is the tech's contact phone, not a proof. The answer's token goes into a link the app builds:
  `<APP_LINK_BASE>/join#t=<token>`. The token sits in the `#` part so no web server or proxy
  log ever records it. `APP_LINK_BASE` is app config (scheme `jovi://` until a link domain
  exists; a universal link domain is out of scope)
- The app opens the phone's share sheet with a short text: the business name, "invited you to
  Jovi", and the link. No phone, percent or name of the tech in the text. The API never sends it
- New public route `POST /auth/invites/preview { token }` -> 200 `{ businessName, invitedName }`
  only for a live invite; used, expired, replaced, unknown and a deleted business all answer one
  404 `invite_not_found`. Limited to 30 per IP per 15 minutes (B52 numbers). Body, not path, so
  the token is not in request logs
- Not signed in: Invitation screen names the business, then sign up or log in, then join.
  Signed in: the Join sheet; Join calls `POST /v1/invites/join { token }` (B08, B52 limits stay)
- **Join proof** as choice 1: `identity.join_invite` drops the verified-phone match. It needs
  a signed-in caller with a live `identity.users` row; the token must be live; the invite is
  then bound to the caller (`used_by`). A retry by the same person answers the business while
  they are still in it. Another person with a used token: 409 `invite_expired`, same as today
- The tech's `identity.users` row is made at sign up, so join no longer makes it from the phone.
  If the row has no phone, join copies the invite's phone as the contact phone
- "Already a member" on invite create stays a hint matched on the contact phone; the real guard
  is join, which never adds a second membership for one person in one business
- New member in the team list shows name, contact phone and login email (owner only,
  `team.manage`)

### Phone rules (B132 migration)

- Choice 6. New migration (never edit B33 or B36's): drop the unique live-phone index on
  `identity.users.phone` and the trigger that ties it to the verified auth phone, and the sync
  from `auth.users.phone`. `identity.users.phone` stays E.164 when set, optional, person sets it
- Supabase Auth users made in V0 have no phone; the phone provider stays off (ADR 0015)
- Customers keep phone as their key (F1, F8): not changed
- The SMS routes (`/auth/sms-codes`, B42) stay in code with the fake SMS for V1 but the apps
  never call them in V0; Welcome shows no phone button

### Web (B134)

- Owner web log in uses `POST /auth/password-logins` through the shared auth client, owners
  only (`canUseOwnerWeb`), session in tab storage (spec `2026-12-14-2205-web-login`). Forgot
  password on web uses the same two reset routes. Sign up stays in the phone app

## Routes (contract written by each build row, ADR 0012)

| Method | Path                                                      | Access    | Row  | Errors                                                                                                           |
| ------ | --------------------------------------------------------- | --------- | ---- | ---------------------------------------------------------------------------------------------------------------- |
| POST   | `/auth/sign-up/codes`                                     | public    | B132 | 400 `validation_failed`, 429 `resend_too_soon`, 429 `rate_limited`, 503 `email_unavailable`                      |
| POST   | `/auth/sign-up`                                           | public    | B132 | 400 `validation_failed`, 422 `password_rejected`, 422 `code_invalid`, 429 `rate_limited`, 503 `auth_unavailable` |
| POST   | `/auth/password-resets`                                   | public    | B132 | 400, 429 `resend_too_soon`, 429 `rate_limited`, 503 `database_busy`                                              |
| POST   | `/auth/password-resets/confirm`                           | public    | B132 | 400, 422 `password_rejected`, 422 `code_invalid`, 429, 503 `auth_unavailable`                                    |
| POST   | `/auth/password-logins`                                   | public    | B37  | 400, 422 `login_failed`, 429 `rate_limited`, 503 `auth_unavailable`                                              |
| POST   | `/auth/invites/preview`                                   | public    | B38  | 400, 404 `invite_not_found`, 429 `rate_limited`                                                                  |
| POST   | `/v1/me/password`, `/v1/me/email`, `/v1/me/email/confirm` | signed_in | B37  | 400, 422 `login_failed` (wrong current password), 422 `password_rejected`, 422 `code_invalid`, 429               |
| GET    | `/v1/me/login`                                            | signed_in | B37  | 503 `database_busy`                                                                                              |
| PUT    | `/v1/me/username`                                         | signed_in | B37  | 400, 422 `login_failed`, 409 `username_taken`, 429 `rate_limited`                                                |

`password_rejected` covers too short, too long and leaked, with a reason field the app shows.
The resend wait and the per-address limit count every request of a purpose for an address or
name (B411), known or not, even when nothing is sent, so a 429 says nothing about accounts.

## B132 build (2026-12-19, autopilot run f574dc7e)

Contract (written first, not yet in `identityRoutes`): `sendSignUpCode`, `signUp`,
`requestPasswordReset`, `confirmPasswordReset` in `packages/shared/src/contract/identity.ts`,
with `loginEmailSchema`, `emailCodeSchema`, `newPasswordSchema`. The password body field takes
1 to 1024 characters so the 10 to 128 rule and the leaked check answer 422 `password_rejected`
(not 400) before a code try is spent. A failed leaked-password lookup answers 503
`auth_unavailable` (fail closed, "try again").

B37 is not built yet, so B132 lays the password base it needs (B37 reuses it, then adds
username, lockout and Me > Login & security):

- `identity.user_logins`: one row per person, the proven login email (unique, lower case) and
  the Argon2id hash (19 MiB, 2 passes). RLS on, no client grant, definer functions only.
  `auth.users` keeps only the placeholder email (ADR 0015)
- Argon2id through a `PasswordHasher` in the identity module (`@node-rs/argon2`, prebuilt, no
  build step); leaked check through a new port `integrations/leaked-passwords` (k-anonymity
  range lookup, first 5 SHA-1 hex characters only) with a fake
- `SessionMinter.ensureEmailUser()` makes the Supabase user with a placeholder email only
- `identity.email_codes` (purpose, address HMAC, IP HMAC, code HMAC, tries, used, replaced) and
  `identity.email_verify_attempts`, same shape and advisory lock as B42's tables; the limit
  logic shared with `sms-codes.ts` where it fits
- Login events: `sign_up` and `password_reset` methods in `audit.login_events`; audit rows with
  no values
- Phone rules migration: `identity.users.phone` nullable; drop `users_phone_live`, the
  `check_user_phone`, `clear_auth_phone` and `follow_auth_phone` triggers; `create_business`
  needs a live `identity.users` row, not a verified phone

Built (2026-12-19): migrations `20261219183000_email_codes` and `20261219183100_contact_phone_only`.
Every request that passes the caps is one `email_codes` row, sent or not (unknown name, or the
"you already have an account" notice: no `code_hmac`), so the per-address, per-IP and day caps
count it the same. So the daily cap counts requests that pass the limits, not only sent emails:
stricter than Resend's 100 a day on purpose. A reset for an unknown name waits about as long as
a real send (running average, `createSendPadding`; one fixed time for every reset since B468),
so time says nothing about accounts. A sign up
that made a Supabase user but saved no account (taken, or the save or mint failed) deletes that
user through `SessionMinter.removeUser` and logs its id at warn. Order on confirm: IP verify limit, password rules and leaked check (no code
try spent), claim the code, then for sign up: Supabase user and mint, then one transaction that
saves the person, login and `sign_up` login row; for reset: save the password and `password_reset`
login row first, then mint (no session for an unsaved password; a failed mint frees the code and
the retry saves the same password again). A removed person's login email stays unique and theirs:
sign up treats it as taken (the "you already have an account" notice, no code), and a reset for it
answers like an unknown name (B132 review). The phone app keeps the password
between Create account and Email code in memory only (`features/auth/email-login-draft.ts`).
`teamMemberSchema.phone` is nullable now: an owner may sign up without a phone.

Left to later rows (B132 builds the reset routes, code and new password only):

- Reset ends other sessions and refresh tokens, clears the lockout (B37, tasks.md task 3). The
  lockout does not exist before B37. **MUST land before password login or reset is reachable**
  (B44 shows Log in): until then a reset leaves the old sessions alive
- `identity.phone_is_removed` reads the self-declared `identity.users.phone` (a contact phone
  since this build). **MUST key on `auth.users` and `deleted_at`, not `identity.users.phone`,
  before SMS login goes live (V1, B31)**: else anyone who types a removed person's phone as their
  contact phone blocks that number's SMS login
- Log in screen and the Welcome "Log in" button: B44 (needs B37). Until then Welcome shows
  "Create account" only behind `passwordLogin` off; the Forgot password screens are reached
  from Log in, so they ship wired but unreachable until B44
- Contact phone refused as a login name (B37) or join proof (B38)

## B37 build (2026-12-19, autopilot run f574dc7e)

Approval: every line below traces to Edan-approved specs (#210 for this spec, #26 for the login
spec). No new product choice.

Contract (written first, not yet in `identityRoutes`) in `packages/shared/src/contract/identity.ts`:
`logInWithPassword` (`POST /auth/password-logins`, `deviceId` as B262), `getMyLogin`
(`GET /v1/me/login`: login email and username, never a pending email), `changePassword`
(`POST /v1/me/password`), `requestEmailChange` (`POST /v1/me/email`), `confirmEmailChange`
(`POST /v1/me/email/confirm`), `setUsername` (`PUT /v1/me/username`), and `usernameSchema`,
`myLoginSchema`. Named `logInWithPassword`, not `passwordLogin`: that is the app config flag.

Decisions made while writing the contract (all inside the approved choices):

- **422 `login_failed`, not 401**: the app client signs the caller out on any 401
  (`onUnauthorized`), so a wrong current password on `/v1/me/*` would log the person out. Wrong,
  unknown and locked names answer the same 422. The per-IP cap (30 wrong logins per 15 minutes)
  is 429 `rate_limited`: it is about the IP, so it says nothing about the name
- **Username needs one letter** (3 to 30 of letters, digits, "." and "\_"): a phone number typed
  as a login name never matches a username, so a contact phone is never a login name (choice 6,
  Phone rules line 3). No "@", so a name is never mistaken for an email
- **Reserved usernames**: every username saved also stores its HMAC under
  `RESERVED_NAMES_HMAC_SECRET` (new config, refused at start if unset, never rotated) in
  `identity.reserved_usernames`. Taken = a live `identity.users.username` or a reserved HMAC, so
  old names and removed people's names are never given to anyone else (login spec lines 15, 16
  say "another person"); the row keeps the saver's id, so a person may take back their own. Erase (B232) then only clears the
  readable column. The lockout HMAC is `LIMITS_HMAC_SECRET` (already required at start)
- **Lockout**: `identity.login_attempts` (name HMAC, IP HMAC, time, no client grant, no business:
  login has none). 5 wrong for one typed name (trimmed, lower case) in 15 minutes locks it for 15
  minutes from the 5th; the API records each failure once. Unknown and locked names still run
  the dummy Argon2 compare. Over 128 characters is a wrong password with no hashing. pg_cron
  deletes rows older than 1 hour, hourly
- **A wrong current password** on `/v1/me/*` counts as a wrong login for the caller's names, so
  a stolen session can't guess the password faster than the lockout allows
- **Ending sessions**: reset ends every session and refresh token of the person (there is no
  current one), then mints. Change password, email or username keeps the caller's session (the
  JWT `session_id`) and ends the others. All in the same transaction as the save, plus an audit
  row with no values (`audit.log`, ADR 0011). Ending a session deletes its `auth.sessions` and
  refresh token rows: no new token is ever minted for it, but an access token already issued
  stays valid until it expires (at most 1 hour, the Supabase JWT expiry)
- **Reset (B132 MUST)**: a new migration replaces `identity.password_reset_save` (never the
  merged one): save the hash, end all sessions and refresh tokens, delete `login_attempts` rows
  for the account's names (email and username HMACs from the API), `password_reset` login row.
  Code send and try counts stay
- **Email change**: the code is bound to the person and the new address (the address key holds
  both; the per-address caps count the plain address). An address another person uses gets the
  same 202 and no code, and the request still counts. On confirm the address is checked free
  again in the same transaction (else `code_invalid`), the old address gets a "your login email
  changed" notice through the email port (a failed notice is logged, not an error)
- **Supabase direct path**: a trigger on `auth.users` refuses a non-empty `encrypted_password`.
  Fix 2026-12-21 (`20261221210000_blank_auth_password_on_create`): hosted GoTrue writes a random
  hash on every new user, so on insert the trigger blanks it; an update to a non-empty value is refused
- Login events: method `password` in `audit.login_events`, with the device HMAC (B262)

Built (2026-12-19): migrations `20261219210000_password_login`,
`20261219210100_users_username_index`, `20261219210200_validate_password_login_checks`,
`20261219210300_login_attempts_cleanup` (job `delete-old-login-attempts`, `41 * * * *`) and
`20261219210400_refuse_auth_password`. Choices made while building, inside the approved lines:

- **Audit row without a business**: `audit.log.business_id` is nullable now; only a person's own
  login change is written without one (`identity.audit_login_change`, before and after null).
  The check `log_business_or_own_login` refuses any other row without a business: only the four
  login-change actions, by the person on their own row, with no values
  Per-business rows were not possible: a new account has no business yet
- **Email change binding**: `identity.email_codes.user_id` (email change only). The row keeps the
  plain address HMAC, so the per-address caps and the resend wait count the plain address, and
  only the asking person's code is found or replaced
- **Lockout race**: `identity.login_attempt_take` counts and takes one row per name under an
  advisory lock before the hash compare; a right password forgets it. A locked try takes no row,
  so the lock ends 15 minutes after the 5th failure. The per-IP cap (30) counts tries, not rows:
  a wrong current password takes one row for each of the caller's names under one `try_id`
- `identity.users.username` is hidden from client roles by column grants (Permissions line 4)
- `GET /v1/me/login` answers 404 `login_not_found` for an account with no login email (none in V0)
- New config `RESERVED_NAMES_HMAC_SECRET`: Terraform secret `reserved-names-hmac-secret`, CI
  smoke dummies, `.env.example`. Must be set before a hosted deploy (the API refuses to start)

Touches: `packages/shared/src/contract`, `apps/api/src/modules/identity`,
`apps/api/src/platform/config.ts`, `supabase/migrations`, `supabase/tests`; tables
`identity.users` (new `username`), `identity.reserved_usernames` (new),
`identity.login_attempts` (new), `identity.user_logins`, `identity.email_codes`,
`audit.login_events`, `audit.log`, `auth.sessions`, `auth.refresh_tokens`, `auth.users` (trigger).
Planned migrations: `20261219210000_password_login`, `20261219210100_users_username_index`,
`20261219210200_validate_password_login_checks`, `20261219210300_login_attempts_cleanup`,
`20261219210400_refuse_auth_password`.

B37 builds these lines:

- This spec: all of Log in (6); Forgot password lines 8 to 11; Emailed codes, the
  `email_change` confirm line; Phone rules line 3 for log in; Permissions line 4 for the new
  definer functions
- Login spec (`2026-12-13-0840-login`, "Email or username and password API"): lines 1 to 14,
  16, 17, 21, 24 to 30, 33 to 37, 39, 41 to 44, 48, 49, 51 to 55, 57. Lines 18 to 20, 22, 23
  and 38 are built as the emailed-code version (choice 5): the new email logs in only after its
  code, an `email_change` code older than 10 minutes or already used fails, the code works only
  for the person who asked, the first to confirm owns the address, a pending email is never
  shown or a login name. Line 46 (forgot password for an unknown name) is covered by B132's
  Forgot password lines 2 and 3. Lines 7, 9, 10, 29, 30 are B132's rules,
  tested again for change password

Not in B37:

- Login spec line 15 (erase clears the readable username): B232, which erases a person
- Lines 31, 32, 40, 45, 58, 59 (SMS codes) and 47 (fresh SMS code): replaced by this spec's
  emailed codes (B132) and choice 5. Line 56 (first password set): no V0 account lacks one;
  back with SMS accounts (V1, B31)
- Line 50 (Supabase email code, magic link, recovery refused): needs real GoTrue, B57
- `identity.phone_is_removed` keyed on `auth.users` and `deleted_at`: stays a MUST for B31
  (SMS login, V1); B37 does not touch SMS
- Screens (Log in, Me > Login & security): B44. Web: B134

## Out of scope

- SMS of any kind, phone code login (V1, B31, B152), owner second factor (V1)
- CAPTCHA (not in V0), social login
- Universal link domain for invite links (needs a domain, Edan); the scheme link works now
- Owner approval of each join (choice 1 option, only if Edan picks it)
- New screens: designs come from B131 (Figma first, then `design/`)
- Push to the owner when a tech joins (not in the product-spec owner notification list)
