# Acceptance: Price row shows the job type's price range in the web job drawer (B310)

Each line becomes one test with the same words. Tests are written before code.
Traces: design `jobs-job-drawer-tech-share-row` (Price `$180 to $420`), product-spec F1, phone
S.4, B296 (PR #522, its Out of scope), B112, B157.

## Job detail (database, pgTAP `supabase/tests/job_detail.sql`)

- [ ] Given a job whose job type has min 18000 and max 42000, when `jobs.job_detail` reads it, then `job_type` has `price_min_cents` 18000 and `price_max_cents` 42000 with its name and icon
- [ ] Given a job whose job type has no range, when `jobs.job_detail` reads it, then `price_min_cents` and `price_max_cents` are null
- [ ] Given a job type that jobs use is edited to a new range (B112, new type row), when `jobs.job_detail` reads the old job, then it still has the old range

## Job detail (contract and API)

- [ ] Given the contract, when a job detail is parsed, then `jobType` needs `priceMinCents` and `priceMaxCents`, each a whole number or null
- [ ] Given the database row, when the repo maps it, then `jobType` is `{ name, icon, priceMinCents, priceMaxCents }` in cents
- [ ] Given `GET /v1/jobs/{jobId}`, when the owner reads an open job, then the answer has the job type's range and `openapi.yaml` shows the two fields

## Web Price row (open job Money card)

- [ ] Given an open job quoted $180 whose job type is $180 to $420, when the Money card shows, then the Price row reads `$180`
- [ ] Given an open job with no quote whose job type is $180 to $420, when the Money card shows, then the Price row reads `$180 to $420`
- [ ] Given a range with cents (min 9550, max 18500), when the row shows, then it reads `$95.50 to $185`
- [ ] Given an open job with no quote whose job type has no range or only one end, when the Money card shows, then there is no Price row
- [ ] Given the new job form, when a job type with a range is picked, then the empty Price box still shows `$95 to $185` (same words from `features/ui`)

## Permissions

- [ ] Given the owner of business A, when they read a job of business A, then the range is of that job's own job type only; a job id of business B answers 404 `not_found` (B157)
- [ ] Given a person without `job.view_all`, when they read a job detail, then it answers 403 `permission_denied` (B157, unchanged)
- [ ] Given a page business without `team.manage`, when an open job's drawer shows, then there is no Money card and no Price row (B296, unchanged)

## Out of scope

- **Phone S.4 range**: the phone owner job screen keeps the quote-only Price row. Showing the
  range there too is a product question for Edan
- **Price row in a done job's Money card** (B240): it shows the closed amount, unchanged
- **Job card layout** and the **Edit job** footer of the design: B273
- **Range on the board, calendar or jobs list**: only the job drawer
- Changing or setting the quote from the drawer
