# Acceptance: Settlement export audit row gets its own door (B265)

Sources: product spec 8.6 (audit every export: who, what, when; matrix "Export to Excel: owner
yes, tech own only"; the database is the last net) and F12 (Excel export per settlement); the
#388 review of B235 and its learning (own audit door per export kind: its table, its right live,
before the file); the approved B71 spec `2026-12-15-0800-monthly-archive`.

## Audit door (database, `audit.record_settlement_export`)

- [ ] Given an owner with `export.run` and a settlement of their business, when the door is called with 2 jobs, then one audit row is written: action `export.run`, table `ledger.settlements`, row id the settlement's id, actor the caller, after holds only `jobs`
- [ ] Given a tech without `export.run` and their own settlement, when the door is called, then the row is written
- [ ] Given a tech without `export.run` and another tech's settlement, when the door is called, then 42501 and no row
- [ ] Given a person with `balance.view_all` but no `export.run` (checked live), when the door is called for another tech's settlement, then 42501 and no row
- [ ] Given a caller not in the business, or a settlement of business B called with business A, when the door is called, then 42501 and no row
- [ ] Given no caller (`auth.uid()` null), when the door is called, then 42501
- [ ] Given a job count of -1 or null, when the door is called, then 22023 and no row
- [ ] Given the function, when its grants are read, then only `jovi_api` may execute it, it is security definer with `search_path = ''`, and it is listed in `business_isolation.sql`

## Settlement export (API, `exportSettlement`)

- [ ] Given a closed settlement with 2 jobs, when the owner exports it, then `audit.record_settlement_export` runs as the caller with the business id, the settlement id and 2, once
- [ ] Given an export, when it runs, then the audit door is called before the file is built, and the jobs export's `audit.record_export` is not called
- [ ] Given an owner whose `export.run` was removed after the token was issued, when they export another tech's settlement, then 403 `permission_denied` and no file is built
- [ ] Given a tech, when they export their own settlement, then they still get the file and one audit row for it
- [ ] Given an export, when it is answered, then the file, its sheets and the answer are the same as before (B71 tests unchanged)

## Permissions

- [ ] Given a tech, when they export another tech's settlement, then 404 `not_found` and no audit row
- [ ] Given a user of business A, when they export with `businessId` of business B, then 404 `not_found` and no audit row
- [ ] Given a person removed from the business after the token was issued, when they export, then 404 `not_found` and no audit row
- [ ] Given a dispatcher without `balance.view_own`, when they export a settlement, then 403 `permission_denied` and no audit row

## Out of scope

- Any change to the file, its sheets, the archive screens or the phone
- The jobs export (`exportJobs`) and its door `audit.record_export`: unchanged
- Giving the tech role `export.run`, or taking a tech's own settlement export away: the 8.6 matrix
  ("tech: own only") and B71 already decide it; a change is a product decision for Edan
- Values in the audit row other than the job count (ADR 0011)
- An audit row when the file build fails after the door (the row records the attempt, as tech pay)
