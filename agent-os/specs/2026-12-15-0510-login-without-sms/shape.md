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
   30 s; 5 codes per email address per hour, 20 per IP per hour, **50 per UTC day for all
   addresses** with an alert. The Resend free plan sends 100 a day, shared with customer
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
- Limits as choice 2, counted per address HMAC and IP HMAC across all purposes; checked IP,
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
  constant log message, no address; same idea as B151)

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
  one neutral 401 `login_failed` for wrong, unknown and locked. The message offers "Forgot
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
| POST   | `/auth/password-resets`                                   | public    | B132 | 400, 429 `resend_too_soon`, 429 `rate_limited`, 503 `email_unavailable`                                          |
| POST   | `/auth/password-resets/confirm`                           | public    | B132 | 400, 422 `password_rejected`, 422 `code_invalid`, 429, 503 `auth_unavailable`                                    |
| POST   | `/auth/password-logins`                                   | public    | B37  | 400, 401 `login_failed`, 429 `rate_limited`, 503 `auth_unavailable`                                              |
| POST   | `/auth/invites/preview`                                   | public    | B38  | 400, 404 `invite_not_found`, 429 `rate_limited`                                                                  |
| POST   | `/v1/me/password`, `/v1/me/email`, `/v1/me/email/confirm` | signed_in | B37  | 400, 401 `login_failed` (wrong current password), 422 `password_rejected`, 422 `code_invalid`, 429               |

`password_rejected` covers too short, too long and leaked, with a reason field the app shows.
The resend wait and the per-address limit count every request for an address or name, known
or not, even when nothing is sent, so a 429 says nothing about accounts.

## Out of scope

- SMS of any kind, phone code login (V1, B31, B152), owner second factor (V1)
- CAPTCHA (not in V0), social login
- Universal link domain for invite links (needs a domain, Edan); the scheme link works now
- Owner approval of each join (choice 1 option, only if Edan picks it)
- New screens: designs come from B131 (Figma first, then `design/`)
- Push to the owner when a tech joins (not in the product-spec owner notification list)
