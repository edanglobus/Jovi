# Acceptance: Customer chip shows the last job amount (B83)

Sources: `reference/product-spec.md` F1 ("existing customer fills name and last address and shows
a chip like '3 past jobs, last $180'"), F8 ("Typing a phone shows past jobs, amounts"), 8.6
(customer details: owner yes, tech no), ADR 0010 (money per business), approved design
`design/mobile/owner-companion-new-job/` (Phone first). Database lines become pgTAP in
`supabase/tests/customer_last_amount.sql`; API lines vitest in `apps/api/src/modules/customers/`;
app lines vitest in `apps/mobile/src/features/new-job/` (pure TS, no component runner).

## Database

- [ ] Given a customer with two done jobs, when the owner looks up the phone, then the answer has the amount of the one closed last
- [ ] Given a customer whose last closed job was canceled, when the owner looks up the phone, then the amount is the last done job's, not the canceled one's
- [ ] Given a customer with only open or canceled jobs, when the owner looks up the phone, then the amount is null
- [ ] Given a done job whose amount was corrected, when the owner looks up the phone, then the corrected amount comes back
- [ ] Given a done job with amount 0, when the owner looks up the phone, then the amount is 0, not null
- [ ] Given the same phone with a done job in business B, when the owner of business A looks it up in A, then A's amount comes back (null if A has no done job)
- [ ] Given a deleted done job, when the owner looks up the phone, then it is not the last job
- [ ] Given two done jobs closed at the same time, when the owner looks up the phone, then the amount of the one with the higher id comes back
- [ ] Given `jobs.jobs`, when its indexes are checked, then a partial index serves the last done job per customer
- [ ] Given `jobs.last_done_amount`, when its grants are checked, then no role (API, authenticated, anon) may run it directly

## API

- [ ] Given an owner and a customer with a done job of 18000 cents, when they look up the phone, then they get 200 with `lastJobAmountCents` 18000 next to the past job count
- [ ] Given a customer with no done job, when the owner looks them up, then `lastJobAmountCents` is null
- [ ] Given a phone with no customer, when the owner looks it up, then the answer is still 200 with customer null

## App (New job chip)

- [ ] Given a customer with 3 past jobs and a last amount of 18000 cents, when the chip shows, then it reads "3 previous jobs, last $180"
- [ ] Given a last amount of 18050 cents, when the chip shows, then it reads "last $180.50"
- [ ] Given a customer with 1 past job and a last amount of 0, when the chip shows, then it reads "1 previous job, last $0"
- [ ] Given a customer with past jobs and no done job, when the chip shows, then it reads "2 previous jobs" with no amount
- [ ] Given a customer with no past jobs, when the chip shows, then it reads "New customer"

## Money format (`@jovi/shared`)

- [ ] Given 18000 cents and `trimZeroCents`, when formatted, then it is "$180"; 18050 is "$180.50"; without the option 18000 stays "$180.00"

## Permissions

- [ ] Given a tech, when they look up a customer, then the answer is 403 and no amount comes back
- [ ] Given a business the caller is not in, when they look up a customer in it, then the answer is 404
- [ ] Given a tech of the business, when the database lookup runs as them, then it is refused (no amount)
- [ ] Given a member who may see customers but not jobs (`customer.view`, no `job.view_all`), when they look up a phone, then they get the customer but the amount is null

## Out of scope

- Customer card and history screens, notes, past addresses (B24, B25, B82)
- Currency per business and non-US money format
- The amount on create job's answer
- Refunds (none in V0)
