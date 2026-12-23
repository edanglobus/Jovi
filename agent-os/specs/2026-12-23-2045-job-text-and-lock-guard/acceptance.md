# Acceptance: text rules for the other job texts, own job before the lock (B552, B553)

Each line becomes one test with the same words. Tests are written before code.

## Text the contract refuses (B552)

- [ ] Given a NUL, tab, line break, DEL, C1 character or half a surrogate pair inside a part name, when `closeJob` or `previewJobClose` is parsed, then it fails on `parts.0.name`
- [ ] Given the same inside a job type name, when `addJobType` or `editJobType` is parsed, then it fails on `name`
- [ ] Given the same inside `q`, when `searchCustomers`, `searchJobs`, `searchJobsTable`, `exportJobs` or `queueJobsExport` is parsed, then it fails on `q`
- [ ] Given half a surrogate pair in `name` or `lastAddress`, when `editCustomer` is parsed, then it fails on that field
- [ ] Given a control character other than a tab or line break, or half a surrogate pair, in the reason, when `cancelJob` or a customer canceled `closeJob` is parsed, then it fails on `reason` or `cancelReason`
- [ ] Given a reason with tabs, `\n`, `\r\n` and `\r`, when either is parsed, then it passes and every line break is `\n`
- [ ] Given letters of other languages and whole emoji, when they are in any of these fields, then they pass
- [ ] Given a saved close whose part name has a tab, when an answer with it is parsed, then it passes
- [ ] Given a NUL or half a surrogate pair in each of these fields, when the route is called, then 400 `validation_failed` and nothing is saved (real database)

## What the apps send (B552)

- [ ] Given a part name, job type name or search text with a tab or half an emoji inside, when the app builds the body, then it is one clean line the contract accepts
- [ ] Given a cancel or close reason with an invisible control character, when either app builds the body, then it is gone and the lines stay
- [ ] Given a part name or reason of control characters only, when it is typed, then it counts as blank; a search with fewer than 2 characters left asks without `q`
- [ ] Given closes saved offline by an older build, one with a tab in a part name, when the phone reads them, then all are kept and that one is sent clean with its same key

## Own job before the lock (B553)

- [ ] Given another tech's job locked by another transaction, when a tech moves it, closes it, or starts an estimate or invoice on it, then 404 `not_found` at once, without waiting for the lock
- [ ] Given a tech's move, close or estimate waits while the owner gives the job away, when it goes on, then 404 `not_found` and nothing is saved
- [ ] Given the tech's own job, or a caller with `job.view_all`, when they move, close or price it, then it works as before

## Permissions

- [ ] Given a caller without the action, when they move, close or price a job, then 42501 as before; from business B, 404 `not_found`
- [ ] Given `job.view_all` without `customer.view`, when they read `jobs.jobs`, `jobs.job_events` or `jobs.job_parts` directly, then no rows; with both, the whole business; `customer.view` held only in business B opens nothing in A
- [ ] Given that same role, when it calls the board, calendar and Jobs table, then it still gets the jobs, customer details hidden
- [ ] Given a tech with neither action, when they read `jobs.jobs` directly, then they still see their open given jobs (`jobs_read_given`)

## Out of scope

- Cleaning saved custom fields in the edit forms: no form sends them (see `shape.md`)
- Same hole in other texts: hand-back and correction reasons, fix request note, estimate and feedback texts, team and business names
- Cleaning text saved before this
