# Acceptance: Edit job types and their prices (B112)

Source: product spec 8.5 (trade pack loaded at signup, fully editable; job types with duration
and price range are data per business), F1 (job type fills a price range), 8.6 table (business
settings: owner only); backlog B112 (jobs keep the old name and price). Database lines become
pgTAP in `supabase/tests/edit_job_types.sql`; API lines become vitest in
`apps/api/src/modules/jobs/` and `packages/shared/src/contract/`.

## Database

- [ ] Given an owner, when they add a job type with a name, icon, duration and price range, then it is saved with a key made from the name, no custom fields, sorted after the others, and `list_job_types` shows it
- [ ] Given a live job type named "Lockout", when a type named " lockout " is added or another type is renamed to it, then the answer is `name_taken` and nothing changes
- [ ] Given a live type whose key the new name makes, when the type is added, then its key gets the next free `_2`, `_3` ending
- [ ] Given a business with 200 live job types, when one more is added, then the answer is `full` and nothing changes
- [ ] Given a job type no job uses, when it is renamed or its price range changes, then the same row (same id) holds the new values
- [ ] Given a job type a job uses, when it is renamed or its price range changes, then the old row is archived with `replaced_by` naming a new row with the same key, icon, duration, fields and sort, and the new values; the answer is the new row
- [ ] Given a renamed job type, when the old job is read (board, work view, ledger line, month breakdown, notification title), then it shows the old name and the old type's price range stays on the old row
- [ ] Given a job type, when an edit sends the values it already has, then nothing is written (no new row, no `updated_at` change, no audit row)
- [ ] Given a price change that leaves min above max, when it is sent, then the answer is `price_range_invalid` and nothing changes
- [ ] Given a job type, when it is archived, then `list_job_types` leaves it out, a new job or a job edit to it answers `unknown_job_type`, and jobs that use it keep it
- [ ] Given an archived job type, when it is archived again, then the answer has the same `archived_at` and nothing is written
- [ ] Given an archived job type, when it is edited, then the answer is `not_found`
- [ ] Given an open job whose type was renamed or archived, when the job's custom fields are edited with its own job type, then the edit is saved and the job keeps that type
- [ ] Given a job type, when it is added, edited or archived, then the audit log has the change
- [ ] Given a job type of another business, when it is edited or archived, then the answer is `not_found`

## API

- [ ] Given an owner, when `POST /v1/job-types` is sent, then the answer is 201 with the new job type, and a retry with the same `Idempotency-Key` answers the same type
- [ ] Given an owner, when `PATCH /v1/job-types/{jobTypeId}` renames a type jobs use, then the answer is 200 with the new id and new name, and `GET /v1/job-types` lists the new one only
- [ ] Given an owner, when `POST /v1/job-types/{jobTypeId}/archive` is sent, then the answer is 200 with `archivedAt` and `GET /v1/job-types` leaves the type out
- [ ] Given a blank or over 60 character name, an icon not in `jobTypeIcons`, a duration outside 5-1440, a negative price, a price above `MAX_QUOTED_PRICE_CENTS`, or min above max, when it is sent, then the answer is 400 `validation_failed` with that field's path
- [ ] Given a `PATCH` with only `businessId`, when it is sent, then the answer is 400 `validation_failed`
- [ ] Given a name a live type has, when a type is added or renamed to it, then the answer is 409 `job_type_name_taken`; given 200 live types, an add answers 409 `job_types_full`
- [ ] Given a price change that leaves min above the stored max, when it is sent, then the answer is 400 with path `priceMinCents`
- [ ] Given an archived, missing or another business's job type, when it is edited or archived, then the answer is 404 `not_found`

## Permissions

- [ ] Given a tech (no `business.manage`), when they add, edit or archive a job type, then the API answers 403 and the database refuses (42501)
- [ ] Given an owner of business A, when they edit or archive a job type of business B, then the answer is 404 and nothing changes
- Reading job types stays as it is: any member (`listJobTypes`)

## Out of scope

- Screens to manage job types (mobile and web lanes, need designs)
- Changing a type's icon, duration or custom fields, reordering types, bringing an archived type back
- Moving open jobs onto the renamed type (every job keeps the version it was made with)
- Showing a renamed type as one row in month breakdowns: Edan chose one row under the current
  name (#342), built in B238 (`agent-os/specs/2026-12-18-1200-renamed-type-one-row`). The
  `jobs.done_in` row of a job still has its own version's name
- Loading a second trade pack into a business
- The F10 job type filter (`search_jobs` by `job_type_id`, saved filters) following a renamed
  type's old versions: it matches only the version picked. A follow-up backlog row covers it
