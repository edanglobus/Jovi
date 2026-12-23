# Acceptance: text rules for the other job texts, own job before the lock (B552, B553)

Each line becomes one test with the same words. Tests are written before code.

## Text the contract refuses (B552)

- [x] Given a NUL, tab, line break, DEL, C1 character or half a surrogate pair inside a part name, when `closeJob` or `previewJobClose` is parsed, then it fails on `parts.0.name`
- [x] Given the same inside a job type name, when `addJobType` or `editJobType` is parsed, then it fails on `name`
- [x] Given the same inside `q`, when `searchCustomers`, `searchJobs`, `searchJobsTable`, `exportJobs` or `queueJobsExport` is parsed, then it fails on `q`
- [x] Given half a surrogate pair in `name` or `lastAddress`, when `editCustomer` is parsed, then it fails on that field
- [x] Given a control character other than a tab or line break, or half a surrogate pair, in the reason, when `cancelJob` or a customer canceled `closeJob` is parsed, then it fails on `reason` or `cancelReason`
- [x] Given a reason with tabs, `\n`, `\r\n` and `\r`, when either is parsed, then it passes and every line break is `\n`
- [x] Given letters of other languages and whole emoji, when they are in any of these fields, then they pass
- [x] Given a saved close whose part name has a tab, when an answer with it is parsed, then it passes
- [x] Given a NUL or half a surrogate pair in each of these fields, when the route is called, then 400 `validation_failed` and nothing is saved (real database)

## What the apps send (B552)

- [x] Given a part name, job type name or search text with a tab or half an emoji inside, when the app builds the body, then it is one clean line the contract accepts
- [x] Given a cancel or close reason with an invisible control character, when either app builds the body, then it is gone and the lines stay
- [x] Given a part name or reason of control characters only, when it is typed, then it counts as blank; a search with fewer than 2 characters left asks without `q`
- [x] Given closes saved offline by an older build, one with a tab in a part name, when the phone reads them, then all are kept and that one is sent clean with its same key
- [x] Given a saved close whose cancel reason cleans to nothing, when the phone reads it, then it is kept and sent as "Customer canceled"
- [x] Given a saved close refused as `validation_failed` for such a text, when the updated app reads it, then it is sent once more with its same key; one that cleaning does not change stays not sent
- [x] Given an added job type row of control characters only, when setup checks and saves, then it is skipped

## Own job before the lock (B553)

- [x] Given another tech's job locked by another transaction, when a tech moves it, closes it, or starts an estimate or invoice on it, then 404 `not_found` at once, without waiting for the lock
- [x] Given a tech's move, close or estimate waits while the owner gives the job away, when it goes on, then 404 `not_found` and nothing is saved
- [x] Given the tech's own job, or a caller with `job.view_all`, when they move, close or price it, then it works as before

## Permissions

- [x] Given a caller without the action, when they move, close or price a job, then 42501 as before; from business B, 404 `not_found`

## Out of scope

- The `jobs_read` policy: `job.view_all` without `customer.view` still reads `jobs.jobs`, its events and parts directly. Edan decides, as in 2026-12-23-1432
- Cleaning saved custom fields in the edit forms: no form sends them (see `shape.md`)
- Same hole in other texts: hand-back and correction reasons, fix request note, estimate and feedback texts, team and business names
- Cleaning text saved before this
