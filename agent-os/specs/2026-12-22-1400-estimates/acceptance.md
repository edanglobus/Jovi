# Acceptance: estimates API (B332, light F16)

Each line becomes one test with the same words. Tests are written before code.
Sources: backlog B332; product spec F16 (light in V0, itemized quote approved by link); roadmap V0
"Release basics (Edan 2026-12-22)" (estimates approved by email link); Edan's light F16 choices
(tax in basis points, number per business, sent copy frozen and a fix is a new version, no
signature); designs `design/v4/v0-release` estimate screens (lines, tax, total, note, valid for);
B124 (techs never see the customer's contact); product spec 8.6 (deny by default, a tech sees
their own jobs); standards `api/http-contract.md`, `api/events.md`, `database/money-and-time.md`,
`database/audit-and-delete.md`.

## Create and read

- [ ] Given an owner and an open job, when they create an estimate with lines "Rekey cylinder" 2 x 4500, "Smart lock" 1 x 24900, "Install labor" 1 x 9500, tax 825 and a note, then it answers 201 with status draft, version 1, subtotalCents 43400, taxCents 3581, totalCents 46981, validDays 30, sentAt, validUntil and decidedAt null
- [ ] Given a business with no estimates, when its first estimate is created, then its number is 1001; the next estimate in that business (another job) is 1002, and another business's first is 1001 too
- [ ] Given two estimates created at once in one business, when both save, then they get two different numbers
- [ ] Given a job that has an estimate, when another estimate is created for it, then it answers 409 estimate_exists
- [ ] Given a create with no lines, tax or validDays, when it saves, then lines is empty, taxBasisPoints 0, validDays 30 and totals 0
- [ ] Given an estimate, when getJobEstimate is called, then it answers its newest version; a job with no estimate answers 404
- [ ] Given a version 2, when getEstimate is called with version 1's id, then it answers version 1 as it was, and version 2's previousVersionId is version 1's id
- [ ] Given lines saved in an order, when the estimate is read, then the lines come back in that order with totalCents = quantity x unitCents
- [ ] Given any estimate answer, when it is read, then it has no customer email, phone or name

## Money

- [ ] Given a subtotal of 43400 and tax 825, when totals are worked out, then taxCents is 3581 (35.805 rounds half up)
- [ ] Given a subtotal of 1000 and tax 825, when totals are worked out, then taxCents is 83 (82.5 rounds up); 1001 at 825 gives 83 (82.58)
- [ ] Given tax 0, when totals are worked out, then taxCents is 0 and totalCents equals subtotalCents
- [ ] Given lines whose unit price is 0, when the estimate saves, then those lines total 0 and it saves
- [ ] Given a total with tax above MAX_QUOTED_PRICE_CENTS, when it is created or edited, then it answers 422 total_too_large and nothing is saved
- [ ] Given 51 lines, a quantity of 0 or 1000, a unitCents below 0 or above MAX_CLOSE_CENTS, a fraction of a cent, tax above 10000, validDays 0 or 366, a line text empty or over 200 chars or with a control character, or a note over 1000 chars, when it is sent, then it answers 400 validation_failed
- [ ] Given a direct table write that skips the API with a wrong total, negative cents or a bad status, when it runs, then the database refuses it
- [ ] Given lines that are not a list, hold a bad or out of range quantity or price, lack text or are more than 50, when an estimate is saved, then the database refuses it with 22023 before any sum and saves nothing

## Edit a draft

- [ ] Given a draft, when the owner edits it with new lines, then every old line is replaced and the totals are worked out again
- [ ] Given a draft, when only the note or tax is edited, then the lines stay and the answer is the whole estimate
- [ ] Given a draft with a note, when it is edited with an empty note, then the note is null
- [ ] Given a sent, approved, declined, expired or replaced estimate, when it is edited, then it answers 409 estimate_frozen and nothing changes

## Send (frozen)

- [ ] Given a draft with lines on a job whose customer has an email, when it is sent, then it answers 200 with status sent, sentAt now and validUntil sentAt + validDays
- [ ] Given a send, when it commits, then one EstimateSent outbox row with the business and payload {estimateId} is written in the same transaction, and nothing is emailed by B332
- [ ] Given a draft with no lines, when it is sent, then it answers 422 no_lines and it stays a draft
- [ ] Given a job whose customer has no email, when the estimate is sent, then it answers 422 no_customer_email and it stays a draft
- [ ] Given a sent estimate, when it is sent again with a new key, then it answers 409 estimate_frozen; with the same Idempotency-Key it answers the first answer
- [ ] Given a sent estimate, when a direct database write changes its lines, rate, note, valid days or totals, then the trigger refuses it
- [ ] Given a sent estimate past validUntil, when it is read, then its status is expired (nothing stored changes)

## Revise (new version)

- [ ] Given a sent estimate, when it is revised, then it answers 201 with a draft of the same number, version 2, previousVersionId the sent one, and a copy of its lines, rate, note and valid days; the sent one stays sent
- [ ] Given a declined or an expired estimate, when it is revised, then a new draft version is made
- [ ] Given a version 2 draft, when it is sent, then version 1 becomes replaced and version 2 is sent
- [ ] Given a draft, when it is revised, then it answers 409 estimate_draft
- [ ] Given an approved estimate, when it is revised, then it answers 409 estimate_approved
- [ ] Given version 1 when version 2 exists, when version 1 is revised, then it answers 409 not_newest
- [ ] Given version 1 approved while a version 2 draft exists, when version 2 is sent, edited or revised, then it answers 409 estimate_approved and the job's quoted price stays version 1's total

## Decide (used by the B333 page)

- [ ] Given a sent estimate of total 46981 on a job with quoted price 30000, when jobs.decide_estimate approves it, then the estimate is approved with decidedAt now and the job's quoted_price_cents is 46981, in one transaction
- [ ] Given a sent estimate, when it is declined, then it is declined with decidedAt and the job's quoted price does not change
- [ ] Given an approve or a decline, when it commits, then one EstimateDecided outbox row with payload {estimateId, decision} is written
- [ ] Given an approved estimate, when the same approve comes again, then it answers the same and writes no second event; a decline after it answers already_decided and nothing changes
- [ ] Given an expired, replaced or draft estimate, when it is approved, then it answers expired, replaced or not_sent and nothing changes
- [ ] Given the job is done, canceled or deleted, when its estimate is approved, then it answers job_closed and nothing changes
- [ ] Given an estimate of business B, when decide is called with business A, then it answers not_found
- [ ] Given version 1 approved and a version 2 sent around the API, when version 2 is decided, then it answers already_decided and the quoted price stays version 1's total

## Jobs it may price

- [ ] Given a done, canceled or deleted job, when an estimate is created, edited, sent or revised on it, then it answers 409 job_closed (deleted: 404 not_found)
- [ ] Given a customer is erased, when their jobs' estimates are read, then the note is null, the line text is erased and the amounts stay; outside the erase a sent line's text still cannot change

## Permissions

- [ ] Given a tech assigned to the job, when they create, read, edit, send and revise its estimate, then it works
- [ ] Given a tech's job closed more than TECH_CONTACT_HOURS ago, when the tech reads its estimate, then the note is null; inside the window and for the owner it shows
- [ ] Given a tech not assigned to the job, when they create or read its estimate or any version of it, then they get 404
- [ ] Given a person whose role lacks job.close, when they call any estimate route, then they get 403 permission_denied
- [ ] Given an owner of business A, when they call an estimate route with business B's estimate or job, then they get 404
- [ ] Given a tech removed from the business after their token was issued, when they call an estimate route, then they get 404
- [ ] Given roles authenticated, anon and service_role, when they write jobs.estimates or jobs.estimate_lines directly or call jobs.decide_estimate, then they are refused; only jovi_api may call the estimate functions
- [ ] Given an estimate change, when it is saved, then audit.log has the row with the note and line text logged as "changed"

## Out of scope

- The estimate email, the approve page `/e/{token}`, its link token, and the owner and tech
  notices on a decision (B333). Until B333, sending writes `EstimateSent` and nothing is emailed
- The estimate screens on phone and web (B334); "pick from parts used on this job" (design);
  lines pre-filled "from job type" (the B334 builder may pre-fill them)
- Invoices, PDF, paid marked by hand (B335)
- Owner marking an estimate approved or declined by hand (customer said yes on the phone):
  Edan said yes on 2026-12-22 (#633), built in B382
- Revising an approved estimate: no, a change after approval means a new estimate (#633)
- Deleting a draft; more than one estimate per job; fractional quantities (hours); a tax rate
  saved per business as a default; discounts; deposits, SMS approval and on-screen signature
  (V1, F16 full)
