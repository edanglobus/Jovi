# Acceptance: customers by who was served last, notes in their history (B580, B600)

Each line becomes one test with the same words.

## `searchCustomers` with `order: "last_job"`

- [x] Given Ana saved first with a job today, and Ben saved last with a job last week, when the list is asked by last job, then Ana comes before Ben; with no `order`, Ben comes first, as today
- [x] Given a customer with no live job (none, or only a deleted one), when the list is asked by last job, then they stand at the time they were saved, with `lastJob` null
- [x] Given a customer whose newest job is booked for next week, or canceled after an older one, when asked by last job, then they stand at their newest job that was not canceled, the one `lastJob` shows (B891)
- [x] Given a customer whose job was done days before its planned day, when asked by last job, then they stand at its close, the start `lastJob` shows
- [x] Given 5 customers, two with a last job at the same microsecond, when read 2 at a time by last job, then each comes once, in order, and every page has the same `total`
- [x] Given a search text, when asked by last job, then only matching customers come, in that order
- [x] Given another word in `order`, then 400 `validation_failed` on `order`
- [x] Given 10,000 customers with two jobs each, when the owner asks by last job, with no search, by 4 phone digits and by part of a name, then each answer comes in under 1 second
- [x] Given seeded jobs, when the read of `jobs.customer_last_start` is planned, then it reads `jobs.jobs` only through one index of a customer's jobs (`jobs_customer_start` or `jobs_business_customer`) (`hot_query_plans.sql`)

## `searchJobs`

- [x] Given an open job quoted $130, when the owner lists jobs, then `quotedPriceCents` is 13000; with no quote, and on a done or canceled job, it is null
- [x] Given a quote of $0 on an open job, then `quotedPriceCents` is 0, not null
- [x] Given a job with notes, when the owner asks with its `customerId`, then `notes` has them; given no `customerId`, then `notes` is null
- [x] Given an erased customer, when the owner asks for their jobs, then `notes` is null
- [x] Given 10,000 jobs, then the speed test of the job search stays under 1 second, also with `customerId`

## Permissions

- [x] Given a tech, when they list their own jobs, with or without `customerId`, then `quotedPriceCents` and `notes` are null on every row, also on their open job with both
- [x] Given a member with `customer.view` and no `job.view_all`, then both are null on their own job; given `job.view_all` and no `customer.view`, then the quote shows and `notes` is null
- [x] Given the owner of A who is a tech in B, when they list across both, then the quote shows only on jobs of A, and the customers by last job are only A's
- [x] Given a member without `customer.view`, when they ask for the customers by last job, then 403; given a business they are not in, then 404
- [x] Given a customer of A and a job of B that carries the same customer id, when A's owner asks by last job, then B's job does not move them
- [x] Given the new door and the replaced functions, then `anon`, `authenticated` and `service_role` can run none of them, and `jovi_api` only `customers.search` and `jobs.search_jobs`

## The phone

- [x] Given the customers list, when it is read or searched, then it is asked with `order: "last_job"` on every page, and the card's title is "Lately"
- [x] Given an open job quoted $130, a done one of $185 and a canceled one, then the rows of the customer end with "Quote $130", "$185" and nothing; an open job with no quote ends with nothing
- [x] Given a job with notes, then they stand under its line; given none, the row is as before
- [x] Given 30 jobs on two pages, then each is its own item of the list, in one card that says "Jobs" and "Newest first" once, at its first row
- [x] Given the jobs load, fail, or there are none, then the card says so as before, and Try again asks only for the jobs
- [x] Given a refused read of the list, the customer or the jobs, then it is the shared `Refused`, `customers-read.ts` has no copy, and no name stays in memory (the B507 tests stay as they are)
- [x] Given the bundle, then it is at most 2 KB over `pre-develop` and under `bundle-limit.json` (measured at build, no test)

## Out of scope

- Notes in the web's customer drawer, and the web's customers list by last job
- The quote on a tech's Jobs tab: a tech gets nothing new
- "Paid" and "Unpaid" on a customer's job rows, opening a job from the customer page
