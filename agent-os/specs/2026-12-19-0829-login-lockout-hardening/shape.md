# Shape: Login lockout hardening (B274, from the #453 review)

## Why

B37 (PR #453, login spec `2026-12-13-0840-login`, shape `2026-12-15-0510-login-without-sms`
"B37 build") locks a password login after 5 wrong tries in 15 minutes. Two gaps stay:

1. **The lock is per typed name, not per account.** `logInWithPassword` takes a try only for the
   typed name's HMAC. A person with an email and a username gets 5 tries on each: 10 guesses per
   15 minutes instead of 5 ("Lockout after 5 wrong passwords", product-spec Auth). The Me checks
   (`proveCurrent`) already count both names; log in does not
2. **The per-IP cap is soft** (#453 review nit, `20261219210000_password_login.sql` line 140).
   `identity.login_attempt_take` counts IP tries under the name locks only. Parallel tries from
   one IP with different names each see the same count, so more than 30 can pass
3. **Wrong limit name in the log** (#453 review suggest, `password-logins.routes.ts` line 105).
   `PUT /v1/me/username` logs every `rate_limited` as `username_per_user`, also when the per-IP
   cap of the current-password check refused it. The `limit` field is log only
   (`platform/errors.ts`), so clients see no change

Same public behavior: wrong, unknown and locked still answer one 422 `login_failed`, after the
same hash compare. No route, contract or app change.

## API (`apps/api/src/modules/identity`)

- **Lock key per account.** A typed name that belongs to a live person uses one lock key,
  `hmac("account", userId)` (new `LimitsHmac` kind `account`, same secret). An unknown name keeps
  its typed-name key `hmac("name", key)`. Every try takes exactly one row either way, so known
  and unknown names cost the same and "one failure, not two" still holds
- `proveCurrent` (change password, email, username) takes the same account key, not the two name
  keys: a Me check and a log in share one counter
- Reset (`setPasswordWithCode`): clears the account key as well as the name keys it clears today
  (`savePassword` in Postgres, `attempts.clear` in memory)
- A rename keeps the lock: the key is the person, not the name
- `setUsername` tells its own limit apart from the per-IP cap: the service answers a separate
  error for the 20-per-minute limit; the route logs `username_per_user` for that one and
  `login_per_ip` (through `loginError`) for the IP cap. Same 429 `rate_limited` body

## Database

One migration, version after everything on `pre-develop` (ends at `20261219210400`) and in open
PRs (#403 ends at `20261219050200`, #462 has none):

- `20261219220000_login_attempt_ip_lock.sql`: `create or replace function
  identity.login_attempt_take(...)` (same signature, so grants and the `business_isolation.sql`
  list stay). First an advisory lock on the IP
  (`hashtextextended('identity.login_attempts:ip:' || ip_hmac, 0)`), then the name locks in sorted
  order as today. Every caller locks in the same order (IP, then names), so no deadlock. The lock
  is held only for the count and insert; the hash compare runs after, outside it
- Comment above the function says the IP cap is now hard

No table change: `identity.login_attempts.name_hmac` now holds a lock key (a typed name's HMAC,
or an account's HMAC). Still an HMAC under `LIMITS_HMAC_SECRET`, never a raw value. Old rows end
in 15 minutes and the hourly cleanup removes them.

Failures stored under a known person's old name keys before deploy stop counting: up to 15 minutes
of fresh tries once, accepted.

## Tests

- API (memory and real database `password-logins.routes.db.test.ts`): per-account lines below
- pgTAP `supabase/tests/password_login.sql`: the IP cap holds with tries for different names
  (function source takes the IP lock first; the cap refuses the 31st)
- Real-database parallel test: 31+ parallel tries from one IP with different names, at most 30
  rows

## Touches

`apps/api/src/modules/identity` (application/password-logins.ts, application/email-codes.ts,
application/ports.ts, adapters/http/password-logins.routes.ts, its tests and
password-logins.routes.db.test.ts), `supabase/migrations` (20261219220000_login_attempt_ip_lock),
`supabase/tests/password_login.sql`; tables `identity.login_attempts` (function
`identity.login_attempt_take`, no schema change).
