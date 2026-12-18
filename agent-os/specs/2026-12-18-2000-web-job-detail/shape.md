# Shape: Owner job detail in the web job drawer (B157)

Owner web (ADR 0016). Edan, issue #183 (2026-12-18): job detail stays a **drawer** for V0, a
full page later. The approved drawer is `design/web/jobs-and-customers/jobs-and-customers-jobs-table-details-open.png`
(Figma `71:1934`, approved 2026-12-13): "Click a row: the drawer shows customer, timeline and
actions". B101 built the drawer from the search row only (no owner job detail route). B157 adds
the route and the two cards the row can't fill: **Customer** and **Timeline**.

## API: `getJobDetail` (new)

- `GET /v1/jobs/{jobId}?businessId=`, tag `jobs`, access `job.view_all` (owner, dispatcher)
- Answer 200: `{ job: { id, number, businessId, status, urgent, scheduledAt, createdAt,
  leadSource, jobType {name, icon}, techId, techName, customer, timeline } }`
  - `customer`: `{ name, phone, address, notes }` only with `customer.view`; else `null`. Also
    `null` once the customer is erased (B59)
  - `timeline`: every status change of the job, oldest first: `{ fromStatus (null = created),
    toStatus, byName (null when no person or no longer a member), at }`. Never the GPS point
- Errors: 400 `validation_failed` (bad id), 403 `permission_denied` (no `job.view_all`), 404
  `not_found` (not in the business, no such job, a deleted job, or a job of another business)
- Database: `jobs.job_detail(business, job)` (security definer, checks `job.view_all` live,
  `customer.view` for the contact), granted to `jovi_api` only. Reads `jobs.jobs`,
  `jobs.job_events`, `jobs.job_types`, `customers.contact_by_id`, `identity.member_name`. No
  table change

## Web

- The job drawer keeps what B101 shows from the row (status, When, Technician, Payment) and adds
  two cards from `getJobDetail`, asked when a row opens (`["jobs", "detail", businessId, jobId]`,
  `gcTime` 0: personal data leaves memory with the drawer)
- **Customer** card: name · phone, address, notes (each line only when set). Without
  `customer.view` (customer `null`): "No access to customer details"
- **Timeline** card ("Everything that happened on this job"): one line per change, time on the
  right in the business time zone. Created: "Created by Avi · source Google" (source only when
  set). Other changes: "<status> · <name>" (name only when known); back to New from a later
  status reads "Back to Unassigned · <name>"
- Loading: "Loading details…" in place of both cards; failed: "Details couldn't load" with Try
  again. The row's part still shows
- Logic in `features/jobs/detail.ts` (timeline lines), the query in `hooks/use-job-detail.ts`

## Not built (see acceptance Out of scope)

Banner "No tech has accepted yet · Resend", "Open" customer link, past jobs line, "Offered to
Dani, Mike, Carlos" names, "Waiting for accept" line, footer Cancel job / Choose a tech, Money
card (B240), full page.
