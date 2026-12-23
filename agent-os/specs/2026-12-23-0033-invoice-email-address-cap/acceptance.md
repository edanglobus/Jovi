# Acceptance: cap invoice emails per customer address (B455)

Each line becomes one test with the same words. Sends and resends count together. Rules: `shape.md`.

## The cap (`invoice-files.db.test.ts`)

- [ ] Given 10 invoice emails to one address in an hour from three jobs, when an invoice of a fourth job is sent or one of the three is resent, then it answers 429 rate_limited with Retry-After, the draft stays a draft and nothing is queued
- [ ] Given 10 emails to one address asked for by the owner, when a tech sends their own job's invoice to it, then it answers 429, and the answer has no address
- [ ] Given two customers of one business with the same address, when their invoices are emailed, then they share one count
- [ ] Given a full address, when an invoice goes to another address, then it is sent
- [ ] Given an address full in business A, when business B sends an invoice to it, then it is sent
- [ ] Given a full address, when a send is refused by it many times, then the job and person limits count nothing
- [ ] Given a send that filled the address, when it comes again with the same Idempotency-Key, then it answers 200 and counts nothing
- [ ] Given a full address, when the hour is over, then the next send works
- [ ] Given sends for several jobs to one address at once with one email left, when they run, then exactly one is sent

## No address kept or logged

- [ ] Given invoice emails that were counted and one that was refused, when the counters and the log are read, then neither holds the address or its plain sha256
- [ ] Given `documents.invoice_inbox` answers null after a send, when the send runs, then it fails, the draft stays a draft and nothing is queued

## Permissions (pgTAP, `supabase/tests/invoice_pdf.sql`)

- [ ] Given a sent invoice, when the owner or the job's own tech asks for `documents.invoice_inbox`, then both get the same hash and never the address
- [ ] Given a tech of another job or an owner of another business, when they ask for it, then they get null; a member without job.close is refused with 42501
- [ ] Given a draft or an erased customer's invoice, when it is asked for, then it answers null
- [ ] Given authenticated, anon or service_role, when they run it, then it is refused with 42501

## Tests that change

- "Given 30 invoice emails asked for by one person..." (B410) sends all 30 to one address. Its jobs get
  different addresses; its words and its checks stay

## Out of scope

- Receipt and estimate emails (`shape.md` says why)
- One inbox under different spellings (`a+1@`, dots in Gmail), and one count for all businesses
- A cap set per business, or a higher one for customers with many jobs (question for Edan)
