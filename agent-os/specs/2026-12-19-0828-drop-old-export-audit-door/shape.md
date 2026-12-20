# Shape: Drop the old `audit.record_export` door and retire the test-only `AuditLog` (B269)

## Scope

B268 (#438, spec `2026-12-19-0230-export-audit-doors`) gave the jobs and compare exports their own
audit doors (`audit.record_jobs_export`, `audit.record_compare_export`). It kept
`audit.record_export` (B27) "so an API still running during the deploy keeps working" and left
dropping it to this row. That door checks only membership, not a right, so it must not stay
(`standards/security/permissions.md`: narrow doors only; the #438 review asked for this row).
The same review left a nit: the platform `AuditLog` port and its in-memory fake
(`apps/api/src/platform/audit.ts`) have no production caller since `createPostgresAuditLog` went;
route tests only build the fake to check it stays empty. No behavior of any route changes.

Sources: product spec 8.6 (audit log, "checks actions, not roles"; the database is the last net),
the approved B268 spec (its Out of scope line on dropping the door), learnings 2026-12-15 (#196)
and 2026-12-18 (#388).

## Why revoke and drop in one migration

The backlog row says "after B268 deploys (revoke, then drop)", meant to protect an old API still
calling the door mid-deploy. Nothing is hosted yet: no API runs in any environment, and the dev
Supabase gets migrations only through CI from `develop`. B268 removed the last API caller in the
same merge, so no running code can call `audit.record_export`. One migration does both steps, in
that order: `revoke execute ... from jovi_api` then `drop function`. The grep below confirms no
caller is left.

## Callers found (grep on `origin/pre-develop`, 2026-12-19)

- SQL: only its own migration `20261215053200_history_export.sql` (create, grants). Other
  migrations name it in comments only (`20261219092000`, `20261218235000`, `20261219130000`). No
  function body calls it
- DB tests: `supabase/tests/history_export.sql` (4 calls and the `audit.log` check of their row);
  `supabase/tests/business_isolation.sql` (the `jovi_api` definer list)
- API code: none. Route tests only assert it is **not** called (`export.routes.test.ts`,
  `archive.routes.test.ts`); those checks stay, they still hold
- Docs: `supabase/AGENTS.md` (B27 door list); `agent-os/standards/database/audit-and-delete.md`
  (names the `AuditLog` port). Old specs and `learnings.md` are history and stay as they are
- `AuditLog` / `createInMemoryAuditLog` users: `platform/audit.test.ts` and five route tests in
  `apps/api/src/modules/analytics/adapters/http/` (`export`, `export-compare`, `archive`,
  `tech-pay`, `settle-ups`). None passes it to `createApp`

## Database (new migration `20261219220300_drop_record_export.sql`, no table change)

```sql
revoke execute on function audit.record_export(uuid, integer) from jovi_api;
drop function audit.record_export(uuid, integer);
```

Version sorts after every migration on `origin/pre-develop` (last `20261219210400`) and in open PRs
(#403: `20261219050000`..`050200`; #462: none).

- `supabase/tests/history_export.sql`: the `audit.record_export` lines and their `audit.log` row
  check go (the door no longer exists); the `analytics.business_time_zone` lines and the "raw
  `audit.record` is refused" line stay. Plan count drops to match
- New `supabase/tests/drop_record_export.sql`: `hasnt_function` for `audit.record_export(uuid,
  integer)`, and the jobs export's audit still works through `audit.record_jobs_export`
- `business_isolation.sql`: remove `'audit.record_export(uuid,integer)'` from the `jovi_api` list

## API (`apps/api/src/platform`, test files only)

- Delete `apps/api/src/platform/audit.ts` and `audit.test.ts` (port and fake, no production user)
- The five route tests drop the fake. Where a test checked `audit.entries()` is empty, it checks
  instead that no `audit.record` statement reached the database (`db.calls`), so each "no audit
  row" line keeps a real check. Comments that name the platform `AuditLog` are reworded
- No contract or route change; `openapi.yaml` untouched

## Docs

- `audit-and-delete.md`: actions that change no row write through a narrow definer door per action
  (e.g. `audit.record_jobs_export`), never raw `audit.record()`; drop the `AuditLog` port mention
- `supabase/AGENTS.md`: drop `audit.record_export` from the B27 list

## Touches

`supabase/migrations` (20261219220300), `supabase/tests` (history_export.sql,
drop_record_export.sql, business_isolation.sql), `apps/api/src/platform/audit.ts` (deleted),
`apps/api/src/modules/analytics/adapters/http` (route tests only), `supabase/AGENTS.md`,
`agent-os/standards/database/audit-and-delete.md`. DB objects: function `audit.record_export`
dropped. No table changes.

## Out of scope

See `acceptance.md`.
