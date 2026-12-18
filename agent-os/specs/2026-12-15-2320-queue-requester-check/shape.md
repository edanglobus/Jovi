# Shape: queue items check the requester's right again before they run (B225)

## Scope

A follow-up from the B200 review (`agent-os/specs/2026-12-15-1735-queue-hardening`) and B224
(`agent-os/specs/2026-12-15-2110-queue-kinds-table`). `platform.enqueue` checks the caller's
action live, but only once, when the item is written. The handler runs later as the system
(after a future `run_at`, a backoff, or up to 5 tries). A person whose role lost the action, or who
was disabled or removed, between enqueue and run still gets the work done (B173: an export of
the business's numbers built and sent to them). Each queue item now keeps who asked for it, and
`platform.claim_queue` checks that person's right again, live, before it hands the item out.

## Database (migration `20261215232000_queue_requester_check.sql`)

- `platform.queue` gets `requested_by uuid references identity.users (id) on delete restrict`
  (nullable) and an index on it (every foreign key has one; `schema_rules.sql`; own migration). Null means
  system work: rows that SQL running as the owner inserts directly (pg_cron, B174). Existing rows
  stay null (no kind exists yet, so there are none in use)
- `state` CHECK adds `'dropped'`: the requester no longer holds the kind's action. Final like
  `done` (`done_at` set, `last_error` says why, never claimed again); `queue_done` and
  `queue_failed` touch waiting rows only, so they leave it alone (unchanged)
- New `platform.person_can(person uuid, business uuid, permission_key text) returns boolean`:
  the live rule `platform.can` uses today (active membership, live business, role, user,
  role permission), for a given person. `stable`, security invoker, `search_path = ''`;
  execute revoked from public, anon, authenticated, service_role, jovi_api (only definer
  functions call it, as the owner). `platform.can(business, key)` is redefined as
  `platform.person_can(auth.uid(), business, key)`: same answer, same grants, the rule is
  written once
- `platform.enqueue` (same 4-argument signature, `create or replace`, grants kept) also saves
  `requested_by = auth.uid()`
- `platform.claim_queue(max)` (same signature): for each picked row with a requester, it reads the
  kind's action from `platform.queue_kinds` and asks `platform.person_can(requested_by,
  business_id, action)`. No: the row is set `dropped`, `done_at = now()`, `last_error =
  'requester no longer holds the action'`, and not answered. A kind with no row any more counts
  as no (fail closed). The check comes before the 5-tries park, so a dropped row never pages a
  person. Rows without a requester are claimed as today
- Every claim re-checks, so a retry after a backoff checks again too

- `platform.clean_outbox_and_queue()` deletes `dropped` rows 7 days after `done_at`, like `done`
  rows (partial index `queue_dropped`); else they pile up and their `requested_by` blocks a hard
  delete of the user
- Lock safety (migrations standard): the key and the state check are added `not valid` and
  validated in `20261215232020`; the indexes are in `20261215232010`

## API

- Worker unchanged: dropped rows never reach it. `claimedRow` keeps `waiting | parked` (the new
  `requested_by` column is dropped by the parse)
- No new TS export. `queue.db.test.ts` proves the end to end path

## Routes

No route added or changed.

## Decisions

- No new product rule. Sources: backlog B225 (B200 review; B173), B224 shape ("a re-check of
  the requester before running is B225"), `standards/security/permissions.md` (a live check
  before any side effect; token claims can be an hour old; check actions, not roles),
  product-spec 8.6 (a disabled tech loses access at once)
- Re-check, not a `run_at` cap: the backlog row offers either. The re-check closes the gap for
  every delay (future `run_at`, backoff, a parked item retried by hand); a cap only shortens it
  and would need a product number. The cap stays out of scope
- The check sits in `claim_queue`, in SQL, next to the lease: it runs in the same statement that
  hands the item out, so nothing runs between the check and the claim, and the worker needs no
  new code or role
- `dropped`, not `parked`: losing a right is normal, not a fault; parked rows are reported to a
  person
- Nullable `requested_by`: owner-run SQL (pg_cron) has no person; such rows are system work, as
  today. The API can only write through `platform.enqueue`, which always sets it
- `on delete restrict`, like `business_id`: users are soft deleted; a hard delete must clear the
  queue first. A soft-deleted user fails `person_can`, so their items drop
