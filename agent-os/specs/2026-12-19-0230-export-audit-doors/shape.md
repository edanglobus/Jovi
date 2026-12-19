# Shape: Jobs and Compare exports get their own audit doors (B268)

## Scope

The jobs export (`exportJobs`, B27) and the compare export (`exportCompare`, B239) write their
audit row through the platform `AuditLog` (`createPostgresAuditLog`), which calls
`audit.record_export`. That door checks only membership, and both use cases call it **after** the
file is built. B235 (tech pay) and B265 (settlement) moved to their own doors; learning 2026-12-18
(#388): "a new export kind gets its own audit door that checks its right live with `platform.can`
and names its own table; call it before building the file". The #407 review asked the same for
Jobs and Compare. The files, their sheets and their numbers do not change.

Sources: product spec 8.6 (audit log: "every sensitive action ... export ... with who, what,
when"; matrix "Export to Excel: owner yes, dispatcher no, tech own only"; "checks actions, not
roles"; the database is the last net), F12 (export on every filtered list and the compare
periods); the approved specs `2026-12-15-0200-history-export` (B27) and
`2026-12-18-2130-compare-export` (B239); the B265 spec `2026-12-19-0026-export-audit-door`.

## Database (new migration `20261219130000_export_audit_doors.sql`, no table change)

Two definer functions, `search_path = ''`, granted to `jovi_api` only, listed in
`supabase/tests/business_isolation.sql`. Both: no caller or not a member of `business` (live):
42501; `jobs` null or below 0: 22023; only the count is kept (ADR 0011), the actor is the caller.

- `audit.record_jobs_export(business uuid, jobs integer) returns uuid`. Right, live: `export.run`,
  or no `job.view_all` (the list read then held only the caller's own jobs: 8.6 "tech: own only";
  the tech role holds no `export.run` and B27 lets a tech export their own). Someone who sees every
  job but has no `export.run` (8.6 dispatcher: no): 42501. Writes
  `audit.record(business, auth.uid(), 'export.run', 'jobs.jobs', gen_random_uuid(), null, {"jobs": n}, null)`
- `audit.record_compare_export(business uuid, jobs integer) returns uuid`. Right, live:
  `export.run` and `job.view_all` and `analytics.view_all` (the route's three rights). Writes
  `audit.record(business, auth.uid(), 'export.run', 'analytics.monthly_stats', gen_random_uuid(), null, {"jobs": n}, null)`

`audit.record_export` is no longer called by the API. It stays in the database for now, so an API
still running during a deploy keeps working (see Out of scope).

## API (`apps/api/src/modules/analytics`)

- New port in `application/ports.ts`: `ExportAuditRepo` with
  `recordJobsExport(userId, lines: { businessId, jobs }[])` (all lines in one `db.asCaller`, so a
  refusal in one business leaves no row) and `recordCompareExport(userId, businessId, jobs)`.
  Postgres side `adapters/db/export-audit.repo.ts`
- `exportJobs`: reads, then records one line per business in `totals`, **then** builds the file.
  `exportCompare`: reads both months, then records, **then** builds the file. Both drop `AuditLog`
- Routes: a 42501 from the door means a right was removed live: 403 `permission_denied`, no file.
  Same 404 rules as today (named business not a member)
- `analytics/index.ts` and `app.ts` wire the repo; the analytics module no longer takes `audit`.
  `createPostgresAuditLog` (no caller left) and its tests go; `createInMemoryAuditLog` stays if
  another test still uses it

## Contract

Route, method, path, body and answer unchanged. Only 403 `when` texts grow:

- `exportJobs`: "... or sees every job of a business but lacks export.run there, checked live"
- `exportCompare`: "lacks export.run, job.view_all or analytics.view_all, checked live"

`pnpm contract` refreshes `apps/api/openapi.yaml`.

## Out of scope

See `acceptance.md`.
