# Acceptance: Jobs and Compare exports get their own audit doors (B268)

Sources: product spec 8.6 (audit every export: who, what, when; matrix "Export to Excel: owner yes,
dispatcher no, tech own only"; checks actions, not roles; the database is the last net) and F12
(export on every filtered list, compare periods); the approved B27 and B239 specs; the B265 spec
and learning 2026-12-18 (#388: own audit door per export kind, its right live, before the file).

## Jobs export door (database, `audit.record_jobs_export`)

- [ ] Given an owner with `export.run`, when the door is called with 3 jobs, then one audit row is written: action `export.run`, table `jobs.jobs`, actor the caller, after holds only `jobs`
- [ ] Given a tech without `export.run` and without `job.view_all`, when the door is called, then the row is written
- [ ] Given a person with `job.view_all` but no `export.run` (checked live), when the door is called, then 42501 and no row
- [ ] Given a caller not in the business, when the door is called, then 42501 and no row
- [ ] Given no caller (`auth.uid()` null), when the door is called, then 42501
- [ ] Given a job count of -1 or null, when the door is called, then 22023 and no row

## Compare export door (database, `audit.record_compare_export`)

- [ ] Given an owner with `export.run`, `job.view_all` and `analytics.view_all`, when the door is called with 5 jobs, then one audit row is written: action `export.run`, table `analytics.monthly_stats`, actor the caller, after holds only `jobs`
- [ ] Given a person missing any one of `export.run`, `job.view_all` or `analytics.view_all` (checked live), when the door is called, then 42501 and no row
- [ ] Given a caller not in the business, or no caller, when the door is called, then 42501 and no row
- [ ] Given a job count of -1 or null, when the door is called, then 22023 and no row

## Both doors

- [ ] Given each function, when its grants are read, then only `jovi_api` may execute it, it is security definer with `search_path = ''`, and it is listed in `business_isolation.sql`

## Jobs export (API, `exportJobs`)

- [ ] Given jobs in two businesses, when the person exports with no `businessId`, then `audit.record_jobs_export` runs as the caller once per business with that business's job count, in one transaction
- [ ] Given an export, when it runs, then the audit door is called before the file is built, and `audit.record_export` is not called
- [ ] Given an owner whose `export.run` was removed after the token was issued, when they export, then 403 `permission_denied` and no file is built
- [ ] Given a person in two businesses refused by the door in the second, when they export, then 403 `permission_denied`, no file and no audit row in either business
- [ ] Given a tech, when they export their own jobs, then they still get the file and one audit row
- [ ] Given more than `EXPORT_MAX_JOBS` jobs, when exported, then 422 `export_too_large` and the door is not called
- [ ] Given an export, when it is answered, then the file, its sheets and the answer are the same as before (B27 tests unchanged)

## Compare export (API, `exportCompare`)

- [ ] Given two months with 3 and 2 jobs, when the owner exports the compare, then `audit.record_compare_export` runs as the caller with the business id and 5, once
- [ ] Given an export, when it runs, then the audit door is called before the file is built, and `audit.record_export` is not called
- [ ] Given an owner whose `export.run` was removed after the token was issued, when they export, then 403 `permission_denied` and no file is built
- [ ] Given both months over `EXPORT_MAX_JOBS`, when exported, then 422 `export_too_large` and the door is not called
- [ ] Given an export, when it is answered, then the file, its sheets and the answer are the same as before (B239 tests unchanged)

## Permissions

- [ ] Given a user of business A, when they export jobs or a compare with `businessId` of business B, then 404 `not_found` and no audit row
- [ ] Given a tech, when they export jobs with no filters, then the file holds only their own jobs and the audit row is in their business
- [ ] Given a person with `analytics.view_all` removed live, when they export a compare, then 403 `permission_denied` and no audit row

## Out of scope

- Any change to the files, their sheets, the phone or web screens (which buttons show)
- Dropping `audit.record_export` from the database: kept so an API still running during the deploy
  keeps working; drop it in a later migration once no API calls it (follow-up item)
- The settlement and tech pay exports and their doors: unchanged
- Giving the tech role `export.run`, or a dispatcher export: 8.6 matrix already decides it
- Values in the audit row other than the job count (ADR 0011)
- An audit row when the file build fails after the door (the row records the attempt, as B265)
