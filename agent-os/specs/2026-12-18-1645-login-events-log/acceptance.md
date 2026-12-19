# Acceptance: Login log not tied to a business (B229)

Sources: Edan's answer on #130 (2026-12-18); backlog B229; ADR 0015 ("every mint audited (user
id, method, no values)"); `reference/product-spec.md` 8.6 (audit log, append-only); B42 spec
`../2026-12-14-2030-sms-code-limits/`, B150 spec `../2026-12-15-1626-sms-login-hardening/`.
Database lines are pgTAP in `supabase/tests/login_events.sql`; API lines vitest in
`apps/api/src/modules/identity/adapters/http/sms-codes.routes.test.ts` and
`sms-codes.routes.db.test.ts` (real Postgres).

## Database

- [x] Given anon, authenticated or jovi_api, when they select, insert, update or delete audit.login_events directly, then they are refused
- [x] Given audit.login_events, when its columns are read, then they are only id, user_id, method, occurred_at and device_hmac (no phone, code, address, token or raw device id; B262 adds device_hmac)
- [x] Given jovi_api, when it runs audit.record_login for a user with method sms_code, then one row holds that user id, that method and the database time
- [x] Given anon or authenticated, when they run audit.record_login, then they are refused
- [x] Given a method that is not a lower case word, when audit.record_login runs, then it is refused (23514) and no row is written
- [x] Given a login row, when the owner updates, deletes or truncates audit.login_events, then the database refuses (append-only)

## API

- [x] Given a right code, when it is posted, then 200 and one login row with the minted session's user id and method sms_code is written
- [x] Given a wrong code, no live code or a rate limited verify, when it is posted, then no login row is written
- [x] Given a phone held only by a removed person, when the right code is posted, then 422 code_invalid, no session is made and no login row is written (Edan #130)
- [x] Given minting fails before or after the session may exist, when the right code is posted, then 503 auth_unavailable and no login row is written
- [x] Given the login row can't be written, when the right code is posted, then 500 internal_error with no session in the answer, and the code stays spent
- [x] Given two right-code posts at once, when they run, then one login row is written
- [x] Given the real database, when a right code is posted through the API, then audit.login_events holds one row for that user with method sms_code

## Permissions

- [x] Public pre-login route, no caller: no change. The login row is written only by the API role, never by a signed-in user or anon (database lines above)
