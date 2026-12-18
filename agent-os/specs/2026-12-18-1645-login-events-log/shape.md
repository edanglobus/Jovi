# Shape: Login log not tied to a business (B229)

## Why

ADR 0015 says every session mint is audited (user id, method, no values), and product spec 8.6
lists "new device login" in the audit log. `audit.log` needs a `business_id`, and a login has
none (a person may be in no business yet, or in several). Issue #130: Edan chose (b), a separate
login log not tied to a business, `audit.login_events`. He also kept today's answer for a
removed person with a right code: `code_invalid`, the same as a wrong code.

## Scope

- **Table** `audit.login_events`: `id`, `user_id` (the auth user the session was minted for),
  `method` (lower case word, `sms_code` today; password login adds its own later), `occurred_at`
  (database clock, UTC). No phone, code, address, device or token. No foreign key: the log
  outlives the person, like `audit.log`. Index `(user_id, occurred_at desc)` for a later reader
- **Rules**: RLS on, no policy, no grant to anyone. Append-only for every role, the owner too
  (triggers refuse update, delete and truncate, like `audit.log`)
- **Write door**: `audit.record_login(user_id uuid, method text)`, `security definer`, plain
  insert, granted only to `jovi_api`. No caller check: there is no caller before the session
  exists; the API calls it only after its own right-code check and a minted session
- **API**: `verifySmsCode` writes the row after `mintFor` answered a session, through
  `SmsCodeStore.recordLogin(userId, method)` (Postgres: `db.asSystem`, the function above;
  memory store: an array, for tests and local runs with no database). If the row can't be
  written, the API hands back no session: the error goes to the error handler (500) and the
  code stays spent (the session may exist in Supabase; nobody gets its tokens)
- **Removed person**: no change in behavior (already `code_invalid`, no session). The tests
  lose their "interim until #130" note and also check that no login row is written

## Out of scope

- **New device login.** The API gets no device id or device name on login today, so it cannot
  tell a new device from a known one. Every mint is recorded instead. Question for Edan: should
  the app send a device id with the code check, and should a new device notify the person or
  the owner? (needs a product decision)
- **Reading the log** (an Activity screen or support tool) and how long rows are kept
- Refresh of a session (B118) is not a new login and writes no row
- Dev-only login shortcut for local runs: another item builds it; if it mints sessions it should
  record them too

## Errors

No new route and no new error code. A failed login row write is an unexpected error: 500
`internal_error`, reported, no token in the answer.
