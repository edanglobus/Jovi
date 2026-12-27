# Audit and Delete

- Soft delete with `deleted_at`. Restore window 30 days. Hard delete only by a scheduled job
- Audit log via Postgres triggers on every business table: who, what, when, before and after.
  Table `audit.log`, trigger function `audit.capture_change()`; `supabase/tests/audit_log.sql`
  fails when a table with `business_id` lacks it. Actions that change no row (like an export):
  a narrow definer per action that checks its right and calls `audit.record()` (e.g.
  `audit.record_jobs_export`); the API never calls raw `audit.record()` and has no audit port
- Personal values never enter the log (ADR 0011): every audited column is listed in
  `audit.columns` as personal or not; personal and unlisted ones are logged as `"changed"`
- Signal tables (like `jobs.board_changes`) hold no personal data, have no audit trigger or soft
  delete, are written only by a trigger, and are excluded by exact name in `audit_log.sql`. One
  row shared by many writers is bumped at commit (deferred constraint trigger, B420), never at
  once, and only once per transaction (a second update rechecks its foreign key: one more lock)
- `platform.outbox` (B76) is signal-like too: ids only, no audit trigger or soft delete (every
  claim would write an audit row), written only by definer functions, excluded by name.
  `platform.queue` (B172, work queue) and `dispatch.offer_measures` (B209, distance count per
  offer) follow the same rule. `dispatch.offer_measures` also skips the usual columns (no `id`,
  `created_at`, `updated_at` or `deleted_at`): its key is `(business_id, offer_id)`
- `platform.erased_customers` (B230, ids and the erase time of every erased customer) is
  signal-like too, keyed `(business_id, customer_id)`, and append-only for every role (a trigger
  refuses update, delete and truncate); never trimmed, so a restored copy can be erased again.
  `identity.erased_members` (B232, keyed `(business_id, user_id, erased_at)` since B284, one row
  per erase, with `login_wiped`, B412: a yes or no, never a value; null for older rows, never filled
  in) and `identity.deleted_accounts` (B357, keyed `user_id`, no `business_id`: a named
  exception in `business_isolation.sql`) follow the same rules, as does
  `identity.closed_businesses` (B386, keyed `business_id`, closes to replay after a restore)
- A removed outside tech (B652) is in `identity.erased_members` too, with `login_wiped` true. Every erase of
  one, live or in a replay, goes through `identity.erase_outside_tech_data`
- A closed business keeps its data, but its outside techs' names and phones go 30 days after the close (B714,
  `identity.erase_closed_outside_techs`, nightly): nobody can open it to erase them by hand. A later purge of the
  rest counts from the same `businesses.deleted_at`
- Derived summaries (`analytics.monthly_stats`, B177: counts and cents, no person) have no audit
  trigger and no soft delete, are written only by definer functions, are excluded by name, and
  set a key with nothing left to 0 instead of deleting it
- `billing.usage` and `billing.usage_keys` (B677) are counters: no audit trigger or soft delete, excluded by
  name. Keys are deleted after 35 days, month counts stay. `billing.business_plans` has the trigger but no
  `deleted_at`: a business always has a plan
- A person's address searches of a day (B734) are a row of `platform.rate_limit_counters`: a hash, no user id. An erase
  does not clear it (the person may work for another business); it goes within 10 minutes after midnight UTC
- `billing.admin_changes` (B679, B681: who changed a switch, a plan or a feature of a business, before, after and why) is a log itself: no audit trigger, excluded
  by name, append-only for every role (triggers refuse update, delete and truncate). `business_id` is null for everyone
- `platform.admin_old_emails` (B853, the login email an admin had before) has no business, no audit trigger and no soft delete: personal data that
  is hard deleted after 30 days, and at once with the admin row or the login's row (an erase deletes only `identity.user_logins`, so a trigger there does it)
- `messaging.push_tokens` (B73, a person's phones, no business) has no audit trigger and no soft
  delete: a phone sends its token again on start. Hard deleted on remove, on Expo's
  `DeviceNotRegistered`, and by a trigger when the account is deleted
- `messaging.push_tickets` (B360, kept Expo tickets: ids and a time, no token text) is
  signal-like: no audit trigger, no soft delete, excluded by name in `audit_log.sql`. A ticket
  lives at most 24 hours; its token's delete takes it (`on delete cascade`)
- Logins go to `audit.login_events` (B229), not `audit.log`: a login has no business. One row
  per minted session (user id, method, time; no values), written by the API through
  `audit.record_login` after the mint; no row written means no session handed back
- A person's own login change (password, email, username; B37) is in `audit.log` with
  `business_id` null (the only rows without one; check `log_business_or_own_login` refuses any
  other), table `identity.user_logins` or
  `identity.users`, row the person, before and after null. Written by the identity definer that
  saves the change (`identity.audit_login_change`), never through a client
- `jobs.tech_adds` (B435, what a tech typed on a job they added) has the audit trigger but
  `undone_at` instead of `deleted_at`: an undone add keeps its row, its personal values wiped
- `dispatch.passes` (B661) has the audit trigger but `state`, `ended_at` and `end_reason` instead of `deleted_at`. The row is
  the sender's: the ids of the receiver are personal, so its log says "changed"
- `messaging.receipt_sends` (B319, B692) and `messaging.untold_moves` (B686) have the audit
  trigger but no `updated_at` or `deleted_at`
- Audit log and ledger are append-only, enforced in the DB (grants + trigger), not only in code
- Business data must never be lost. When in doubt, keep it
