# Shape: estimates API (B332, light F16)

## Scope

Backlog B332. Product spec F16 ("light in V0": an itemized quote the customer approves by link;
SMS and on-screen signature are V1, roadmap V1 "F16 full"), roadmap V0 "Release basics (Edan
2026-12-22)": "light F16 (estimates approved by email link ...)". Edan's light F16 choices (run
notes, 2026-12-22): tax in basis points, an estimate number per business, the sent copy is frozen
(a fix is a new version), approval by email link with no signature. Designs
`design/v4/v0-release/phone-estimate.png`, `web-estimate.png` (fields: lines with text, qty,
price; subtotal, tax %, total; note to customer; valid for N days; "Once sent, this estimate
can't be changed. Edits make a new version") and `email-estimate.png`,
`customer-approve-estimate.png` (B333, for the fields they need: number, total, valid until,
lines, note). Glossary: say "estimate", never "quote".

API and database only. Screens are B334; the approve page, its link token and the email are B333.

## Model

- One estimate per job (one `number`), many versions. A version is one row of
  `jobs.estimates`; its lines are rows of `jobs.estimate_lines`
- Number: per business, counting up from 1001 like job numbers, given at create, the same on
  every version. Shown `E-1007` (`ESTIMATE_NUMBER_PREFIX`)
- Status stored: `draft`, `sent`, `approved`, `declined`, `replaced`. `expired` is read live:
  a `sent` row with `now() >= valid_until` answers `expired` (no cron, no stored change)
- `draft`: editable. `send` freezes it: from then on no line, rate, note or valid days changes
  (database trigger, not only the API). Only status moves after that:
  `sent -> approved | declined | replaced`
- `revise` (from the newest version when it is sent, declined or expired) makes a new draft,
  `version + 1`, `previous_version_id` set, lines copied. Sending it turns the version before it
  from `sent` into `replaced` (so the old link can no longer be approved). Approved: no revise
- One approved version per job: once any version is approved (its total is the job's quoted
  price), under the job's lock send, edit and revise of any version answer `estimate_approved`
  and decide of another version answers `already_decided` (v1 approved while a v2 draft exists)
- Money: `line total = quantity x unit_cents`; `subtotal = sum(lines)`;
  `tax = round_half_up(subtotal x bp / 10000)` (8.25% of $434.00 = $35.805 -> $35.81, as the
  design); `total = subtotal + tax`. All `bigint` cents in the DB, computed in the database
  function that saves (one place), stored on the row so a sent copy never changes
- Decide (used by the B333 page, no route here): `jobs.decide_estimate(business, estimate,
decision)` as `jovi_api` only. Approve: status `approved`, `decided_at`, the job's
  `quoted_price_cents` becomes the total, outbox `EstimateDecided`. Decline: status `declined`,
  outbox `EstimateDecided`. Expired, replaced, draft, already decided, job done or canceled or
  deleted: refused with an outcome, nothing changes. Same decision twice answers the first
- Events (ids only, `api/events.md`): `EstimateSent {estimateId}` on send,
  `EstimateDecided {estimateId, decision}` on decide. No listener in B332: B333 adds the email
  and the owner and tech notices as new listeners ("new behavior = new listener")

## Contract (written first: `packages/shared/src/contract/estimates.ts`)

All tag `jobs`, access `job.close` (who may close, so price, the job: the owner any job, a tech
only a job assigned to them, checked live in the definer function; else 404). Writes that make
something are idempotent. `estimateRoutes` is exported from `@jovi/shared`; `test-writer` spreads
it into `apiRoutes` with the red tests and runs `pnpm contract`.

| id               | method, path                             | answer           | route errors                                                                                         |
| ---------------- | ---------------------------------------- | ---------------- | ---------------------------------------------------------------------------------------------------- |
| `createEstimate` | POST `/v1/jobs/{jobId}/estimates`        | 201 `{estimate}` | 404 not_found, 409 job_closed, 409 estimate_exists, 422 total_too_large                              |
| `getJobEstimate` | GET `/v1/jobs/{jobId}/estimate`          | 200 `{estimate}` | 404 not_found (also: no estimate yet)                                                                |
| `getEstimate`    | GET `/v1/estimates/{estimateId}`         | 200 `{estimate}` | 404 not_found                                                                                        |
| `editEstimate`   | PATCH `/v1/estimates/{estimateId}`       | 200 `{estimate}` | 404, 409 job_closed, 409 estimate_frozen, 409 estimate_approved, 422 total_too_large                 |
| `sendEstimate`   | POST `/v1/estimates/{estimateId}/send`   | 200 `{estimate}` | 404, 409 job_closed, 409 estimate_frozen, 409 estimate_approved, 422 no_lines, 422 no_customer_email |
| `reviseEstimate` | POST `/v1/estimates/{estimateId}/revise` | 201 `{estimate}` | 404, 409 job_closed, 409 estimate_draft, 409 estimate_approved, 409 not_newest                       |

- Input: `businessId` in body (writes) or query (reads). Lines: at most 50, text 1-200 chars
  trimmed with no control characters, quantity 1-999, unitCents 0-`MAX_CLOSE_CENTS`. Tax
  0-10000 bp (default 0). Valid days 1-365 (default 30). Note at most 1000 chars, new lines
  allowed, empty clears it. PATCH `lines` replaces every line
- `total_too_large`: total above `MAX_QUOTED_PRICE_CENTS` (it may become the job's price)
- Answer `estimateSchema`: id, businessId, jobId, number, version, previousVersionId, status,
  lines (text, quantity, unitCents, totalCents) in their order, subtotalCents, taxBasisPoints,
  taxCents, totalCents, validDays, note, createdAt, updatedAt, sentAt, validUntil, decidedAt.
  No customer email or phone in it (a tech must not see the contact, B124). The note may name
  the customer: a tech without `job.view_all` reads it as null once their job closed more than
  `TECH_CONTACT_HOURS` ago (the searchJobs customer-detail rule, `jobs.estimate_note_shown`)
- Jobs it may price: not done, not canceled, not deleted (`job_closed`)

## Database (`supabase/migrations/20261222140000_estimates.sql`)

- `jobs.estimates`: id (uuid v7), business_id, job_id, number, version, previous_version_id,
  status, tax_basis_points, valid_days, note, subtotal_cents, tax_cents, total_cents (bigint,
  checks >= 0), created_by, created_at, updated_at, sent_at, valid_until, decided_at, deleted_at.
  Unique `(business_id, job_id, version)` and `(business_id, number, version)`; a job's rows share
  one number (checked in the function). Checks: status list, bp 0-10000, valid days 1-365, note
  length, sent fields set exactly when not draft
- `jobs.estimate_lines`: id, business_id, estimate_id, position, text, quantity, unit_cents,
  total_cents, created_at, updated_at; unique `(estimate_id, position)`; index on
  `(business_id, estimate_id)`. No `deleted_at` (exception to `database/migrations.md`, like
  `jobs.job_parts`): a draft's lines are replaced whole on edit (hard delete, the audit log keeps
  the old rows) and a sent version's lines never change
- The DB functions check the lines jsonb before summing (a list of at most 50 objects, text a
  string, whole quantity 1-999 and unit_cents 0-10000000): a bad list answers 22023, not a cast
  error
- Frozen: a trigger refuses any line insert, update or delete on a non-draft estimate, and any
  change to a non-draft estimate other than the status moves above (and `updated_at`,
  `decided_at`, `deleted_at`)
- Number: next per business under a per-business advisory lock (as job numbers), from 1001
- RLS on both, no table grants to `authenticated` writes; reads and writes only through definer
  functions as the caller (`jovi_api`, caller's claims): `jobs.create_estimate`,
  `jobs.job_estimate`, `jobs.estimate`, `jobs.edit_estimate`, `jobs.send_estimate`,
  `jobs.revise_estimate`, each checking `job.close` and the own-job rule live, like
  `jobs.close_job`. `jobs.decide_estimate` is `jovi_api` only, asSystem (B333 calls it)
- Audit trigger on both tables; every column in `audit.columns` (`note` and line `text`
  personal: free text)
- `jobs.erase_customer_details` also clears the note of the estimates on the erased customer's
  jobs and sets their line text to `erased` (free text that may name the customer), in the
  `jobs.erasing` window (`jobs.estimate_erasing`); quantities and amounts stay: business records
- pgTAP: `supabase/tests/estimates.sql`

## Decisions (autopilot, small and reversible)

- Estimates live in the jobs module and schema (not a new `documents` module): an estimate is
  the job's price before the work, its approval writes `jobs.jobs.quoted_price_cents` in the same
  transaction, and its rights are the job's. `architecture.md` updated: `documents` comes with
  invoices and PDFs if B335 needs it
- No new permission key: `job.close` (pricing the job) covers build, edit, send and revise
- Sending the email is B333, not B332: B333 owns the email design and the approve page the link
  opens, and an email whose link has no page would be broken. B332's send freezes the copy and
  writes `EstimateSent`; B333 adds the listener. Until B333 merges, "sent" sends nothing:
  `EstimateSent` has no listener, so estimates sent before B333 merges are never emailed (B333
  decides whether to send those late)
- Send needs the customer's email (approval is by email link); the check answers only yes or no,
  so a tech still never sees the address
- `replaced` is a sixth status: without it an old sent copy could still be approved after its
  fix was sent
- Integer quantity (the designs show whole numbers)

## Out of scope

- Lines pre-filled "from job type": not here; the B334 builder may pre-fill them

- See `acceptance.md`
