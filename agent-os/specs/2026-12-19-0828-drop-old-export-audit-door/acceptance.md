# Acceptance: Drop the old `audit.record_export` door and retire the test-only `AuditLog` (B269)

Each line becomes one test with the same words. Tests are written before code.

## Database

- [ ] Given the migrations ran, when the functions are listed, then `audit.record_export(uuid, integer)` does not exist
- [ ] Given the migrations ran, when `jovi_api`'s definer functions are listed, then `audit.record_export` is not among them and `audit.record_jobs_export` and `audit.record_compare_export` still are
- [ ] Given an owner of a business, when the API records a jobs export through `audit.record_jobs_export`, then one `export.run` row on `jobs.jobs` is kept (the export audit still works without the old door)
- [ ] Given the API, when it calls raw `audit.record`, then it is refused with 42501 (unchanged)

## API

- [ ] Given the API source, when it is searched, then no file defines or imports a platform `AuditLog` port or `createInMemoryAuditLog`
- [ ] Given a jobs, compare, settlement or tech pay export, when it runs, then `audit.record_export` is not called (existing checks, unchanged)
- [ ] Given a request that ends in 404, 403 or 422 on an export, or a settle-up that is only read, when it is answered, then no audit statement reaches the database (replaces the empty in-memory log checks)

## Permissions

- [ ] Given a member without `export.run` who sees every job, when they export jobs, then they get 403 and no audit row (B268 behavior, unchanged)
- [ ] Given a caller of business A, when they export for business B, then they get 404 and no audit row (unchanged)

## Out of scope

- A two-step deploy (revoke first, drop in a later release): nothing is hosted and no API calls the door, so one migration does both (see `shape.md`)
- Editing merged migrations or old specs and learnings that name `audit.record_export`: history stays
- Any change to export files, contract texts, rights or the other audit doors
- Product questions: none
