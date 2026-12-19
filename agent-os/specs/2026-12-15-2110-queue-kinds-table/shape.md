# Shape: queue kind and action kept together in SQL (B224)

## Scope

A follow-up from the B200 security review (`agent-os/specs/2026-12-15-1735-queue-hardening`).
B200 made `platform.enqueue(business, action, kind, payload, run_at)` check
`platform.can(business, action)`, but the caller passes both the action and the kind. Nothing in
the database ties them: a caller (a bug, or a later use case written by hand) can pass a weak
action it holds with an owner-only kind, and the check passes. The kind's action now lives in
SQL, in one row per kind, and `platform.enqueue` reads it itself.

## Database (migration `20261215215000_queue_kinds.sql`)

- New table `platform.queue_kinds`: `kind text primary key` (same name rule as
  `platform.queue.kind`), `action text not null references identity.permissions (key)`, plus an
  index on `action` (every foreign key has one; `schema_rules.sql`). A global catalog, no
  `business_id` (like `identity.permissions`): RLS on, no policy, no grant to `anon`,
  `authenticated` or `jovi_api`; only definer functions read it. No audit trigger (rows only
  change through migrations)
- Rows are added by the migration of the module that adds the kind
  (`insert into platform.queue_kinds (kind, action) values ('exports.build', 'export.run')`).
  No kind exists yet, so this migration adds no rows
- Drop `platform.enqueue(uuid, text, text, jsonb, timestamptz)`; create
  `platform.enqueue(business uuid, kind text, payload jsonb, run_at timestamptz default now())`.
  It reads the kind's action from `platform.queue_kinds`; a kind with no row is refused `42501`
  (fail closed). Then `platform.can(business, action)` as today, else `42501`. Same body,
  `security definer`, `search_path = ''`, revoked from public, anon, authenticated,
  service_role; granted to `jovi_api`. Dropping the 5-argument form leaves no path where the
  caller names the action
- `platform.queue` unchanged. No foreign key from `platform.queue.kind` (see Out of scope)
- `supabase/tests/business_isolation.sql`: the definer list names the new signature

## API (`apps/api/src/platform/queue.ts`)

- `defineQueueKind(name, { schema })`: the `action` option is removed (the database holds it).
  Name rule and the "already defined" check stay
- `enqueue(query, kind, { businessId, payload, runAt? })`: same payload check first, then calls
  `platform.enqueue(business, kind, payload, run_at)` (no action)
- Worker unchanged

## Routes

No route added or changed.

## Decisions

- No new product rule. Sources: backlog B224 (B200 security review), B200 shape ("the action
  lives on the kind ... so a use case can't forget it or pass the wrong one"),
  `standards/security/permissions.md` (live `platform.can()` before any side effect; check
  actions, not roles), `standards/database/rls.md` (catalog tables with no `business_id`)
- One source of truth: the action is in SQL only. A TS copy would need a drift test and could
  still be passed wrong; a kind whose row is missing is refused at enqueue, and its module's DB
  API test (`asCaller` + `enqueue`) finds that before merge
- Unknown kind answers `42501`, the same as a missing right: the API maps it to `forbidden`,
  and the caller learns nothing about which kinds exist
- The worker does not read `queue_kinds`: handlers run as the system (B200); a re-check of the
  requester before running is B225
