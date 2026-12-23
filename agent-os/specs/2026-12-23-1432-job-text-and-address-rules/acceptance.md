# Acceptance: job text rules, hidden address, safe undo (B524, B531, B514)

Each line becomes one test with the same words. Tests are written before code.

## Text of a job (B524)

- [ ] Given a NUL, tab, line break, DEL or C1 character inside `customerName`, when `createJob` or `addOwnJob` is parsed, then it fails on `customerName`
- [ ] Given the same inside `address`, when `createJob`, `addOwnJob` or `editJob` is parsed, then it fails on `address`
- [ ] Given the same inside a text custom field, when `createJob`, `addOwnJob` or `editJob` is parsed, then it fails on `customFields.<key>`
- [ ] Given a control character other than a tab or line break inside `notes`, when any of the three is parsed, then it fails on `notes`
- [ ] Given `notes` with tabs, `\n`, `\r\n` and `\r`, when any of the three is parsed, then it passes and every line break is `\n`
- [ ] Given a tab or line break only at the ends of a name or address, when it is parsed, then it is trimmed and passes
- [ ] Given letters of other languages, emoji and "·", when they are in any of these fields, then they pass
- [ ] Given a NUL in name, address, notes or a custom field, when the route is called, then 400 `validation_failed` and nothing is saved (all three routes, real database)
- [ ] Given a saved job whose custom field has a tab, when an answer with it is parsed, then it passes
- [ ] Given a name, address, apt note and custom text with a tab or line break inside, when the web or phone new job form builds the body, then each is one space and the contract accepts it
- [ ] Given notes of two lines, when either form builds the body, then both lines stay

## Calendar address (B531)

- [ ] Given a caller with `customer.view`, when they read the calendar, then each job has its address
- [ ] Given a caller with `job.view_all` and no `customer.view`, when they read the calendar, then `address` is `""` on every job, the canceled ones too when asked for
- [ ] Given that caller holds an open job, when they read the calendar, then that job has its address, and once it is done it is `""`
- [ ] Given the same jobs, when that caller reads the calendar and the Jobs table, then the same jobs show an address
- [ ] Given an answer with `address` `""`, when it is parsed with the contract, then it passes
- [ ] Given a job with no address, when the web Day block draws, then the second line is the price or "offered to 2" alone, or empty, with no "·"
- [ ] Given a job with no address, when the web assign drawer opens, then there is no Where row
- [ ] Given a job with no address, when the phone block draws, then its label is the job type alone and there is no second line

## Undo (B514)

- [ ] Given a job the caller did not add, locked by another transaction, when they undo it, then 404 `not_found` at once, without waiting for the lock
- [ ] Given two undos of one job at the same moment, when both finish, then both answer 200 and the job is removed once
- [ ] Given an undo waits while the owner gives the job away, when it goes on, then 409 `undo_too_late`

## Permissions

- [ ] Given a person with `customer.view` only in business B, when they read the calendar of A with `job.view_all` there, then addresses of A are `""`
- [ ] Given a role with `job.view_all` and `job.add_own` but no `customer.view`, when they read the calendar and the Jobs table after adding a job for a known customer, then they get the address they typed, never the saved name, and an all-zero customer id in the table
- [ ] Given a tech with no `job.view_all`, or a caller from business B, when they read the calendar of A, then they are refused as before
- [ ] Given a caller from business B, when they undo a job of A, then 404 `not_found`

## Out of scope

- Control characters in the other job texts: `cancelJob` reason, `closeJob` cancel reason and part names, job type names. Same hole, a follow-up row
- Half a surrogate pair (`"\ud800"`) in a custom field or an edit: Postgres refuses it in JSON too, also a 500. Same follow-up row
- Changing the `jobs_read` policy: Edan decides
- Cleaning text saved before this
