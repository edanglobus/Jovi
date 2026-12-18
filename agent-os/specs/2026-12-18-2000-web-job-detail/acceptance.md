# Acceptance: Owner job detail in the web job drawer (B157)

Sources: `reference/product-spec.md` 8.6 (whoever sees every job sees its history) and F1, the
B157 row, Edan #183 (drawer for V0, full page later), the approved design
`design/web/jobs-and-customers/jobs-and-customers-jobs-table-details-open.png` (`71:1934`) and
its README. Tests: `job-detail.routes.test.ts` (API), `supabase/tests/job_detail.sql`
(database), `features/jobs/detail.test.ts` and `pages/jobs-page.dom.test.tsx` (web).

## API `GET /v1/jobs/{jobId}`

- [x] Given an owner with `job.view_all` and `customer.view`, when they read a job of their business, then they get 200 with the job, its job type, tech name, customer (name, phone, address, notes) and timeline
- [x] Given a caller without `job.view_all`, when they read a job, then 403 `permission_denied` and the database is not asked
- [x] Given a business the caller is not in, when they read a job, then 404 and the database is not asked
- [x] Given no such job in the business, when it is read, then 404 `not_found`
- [x] Given a job id that is not a uuid, when it is read, then 400 `validation_failed`

## Database `jobs.job_detail`

- [x] Given a job that was created, offered and accepted, when the owner reads it, then the timeline lists the three changes oldest first with who made each and when
- [x] Given someone with `job.view_all` but no `customer.view`, when they read a job, then customer is null (no name, phone, address or notes)
- [x] Given a job of business B, when an owner of A asks with business A, then not_found
- [x] Given the customer's record was erased, when the owner reads the job, then customer is null
- [x] Given a deleted job, when it is read, then not_found
- [x] Given a tech without `job.view_all`, when they call it, then it is refused
- [x] Given a move with a GPS point, when the timeline is read, then no point is in the answer

## Web job drawer

- [x] Given a job row is opened, when the detail loads, then the Customer card shows name · phone, address and notes, and the Timeline card shows a line per change with its time in the business zone
- [x] Given a created event with lead source Google by Avi, when the timeline shows, then it reads "Created by Avi · source Google"
- [x] Given a later change by Dani to Accepted, when the timeline shows, then it reads "Accepted · Dani"; with no name it reads "Accepted"
- [x] Given a change back to New from a later status, when the timeline shows, then it reads "Back to Unassigned" and who did it ("Back to Unassigned · Avi")
- [x] Given no `customer.view` (customer null), when the drawer shows, then the Customer card reads "No access to customer details"
- [x] Given the detail is loading or failed, when the drawer shows, then "Loading details…" or "Details couldn't load" with Try again shows, and the row's status, When and Technician still show

## Permissions

- [x] Given the API, when any caller reads a job, then `job.view_all` is checked live in the database and `customer.view` decides the contact (covered above)

## Out of scope

Questions for Edan are marked (Q).

- Banner "No tech has accepted yet · Offered to 3 techs 4 min ago · Resend": Resend and the
  offer age need their own row (dispatch actions on web)
- "Offered to Dani, Mike, Carlos" names and the "Waiting for accept" line: the timeline lists
  status changes only; offer names need `dispatch.job_offers` in the answer (follow-up)
- Customer "Open" link and "2 past jobs · last: Thermostat install, Aug 14": need the customers
  page to open one customer from a link (follow-up)
- Footer actions Cancel job (B?) and Choose a tech (B147 has the drawer on the calendar): own rows
- Money card and Correct the amount: B240
- (Q) Full job page (design 03 Job detail): later, per #183
