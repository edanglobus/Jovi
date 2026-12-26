# Acceptance: an answer we cannot read is our error (B742)

Each line is one test, same words. API: `http.test.ts`, `route.test.ts`, `logger.test.ts`, `monitoring.test.ts`, `outbox.test.ts`, `queue.test.ts` and the page tests. Database: `customer_re_erase.sql`.
Restore: `restore-check.test.mjs`, `restore.db.test.mjs`.

## A ZodError is a 500

- [x] Given a plain route whose work throws a `ZodError`, when it is called, then the answer is 500 `internal_error` "Something went wrong" with no `details`, one error line is written and it is reported once
- [x] Given the unsubscribe, receipt, estimate, logo and job link pages, when the database answers something their repo can't read, then each answers 500 and it is reported once
- [x] Given a typed route whose own data fails a zod check, when it runs, then the answer is 500 `internal_error` and it is reported once, as before
- [x] Given wrong params, query or body on a typed route, when it is called, then the answer is still 400 `validation_failed` "Check the fields" with the same `details`, the handler does not run and nothing is reported
- [x] Given a bad token or a bad form on a page, when it is asked for, then it answers its own 404 or 400 page, as before
- [x] Given the database is down, when the unsubscribe, receipt, estimate or job link page is asked for, then it answers its 503 page, as before

## No personal data in the log

- [x] Given a `ZodError` with a name as a record key, an unknown key, a value list and a custom message that holds a name, when it is logged, then the line has the issue codes and safe paths and none of those texts, in the message or the stack
- [x] Given that error, when it is reported, then the reported error and its causes hold none of those texts either
- [x] Given a `ZodError` as the cause of another error, such as an answer outside its contract, when it is logged and reported, then the same holds
- [x] Given a `ZodError`, when it is logged, then the stack still names the file that parsed
- [x] Given any caller of the reporter, when it reports a raw `ZodError`, then the tracker gets the safe error and the same context
- [x] Given an `AggregateError` that holds a `ZodError`, when it is reported, then its errors are safe too
- [x] Given an error with no `ZodError` in it, when it is reported, then the tracker gets that same error
- [x] Given a listener that throws a `ZodError` with a name as a key, when the row is marked failed, then the saved error has only the safe text, and a phone number is scrubbed
- [x] Given a handler that throws a `ZodError` with a name as a key, when the row is marked failed, then the saved error has only the safe text

## A replayed erase ends the open jobs

- [x] Given a copy where a listed customer has a new, an offered, an accepted, an on the way and an arrived job, when `platform.re_erase()` runs, then all five are canceled, closed at the listed erase time by no one, with no reason, and keep the tech they had
- [x] Given those jobs had an open offer, an accepted offer and a waiting job link, when the replay runs, then the offers are canceled and the link has ended
- [x] Given the replay, when the job events and the audit log are read, then each job has one event to canceled with no person, and no audit row holds the customer's old values
- [x] Given the replay, when notifications, the outbox and the queue are read, then no row was added
- [x] Given the replay, when jobs, ledger lines and settle-ups are read, then done and canceled jobs, deleted jobs and all money are as before
- [x] Given a listed customer who is already clean but has an open job, when the replay runs, then the job is canceled and the customer is counted
- [x] Given the replay ran, when it runs again, then it answers 0 and writes no event and no audit row
- [x] Given another customer of the business with an open job, when the replay runs, then that job is as before
- [x] Given a customer with an open job, when the owner erases them live, then the answer is still `has_open_job` and nothing changes

## Restore

- [x] Given a dump from before the erase with an open job, and lists exported after it, when it is restored and the lists applied, then the job is canceled and every check passes
- [x] Given a copy with more job events, month stats or board changes than the manifest, when it is checked, then the row counts pass; with fewer, they fail
- [x] Given a copy where a listed customer has an open job, when it is checked, then the erased check fails and names only ids and counts

## Permissions

- [x] Given `anon`, `authenticated`, `service_role` or `jovi_api`, when they call `jobs.end_open_jobs` or `customers.re_erase`, then 42501
- [x] Given a list row of business A that names a customer of business B, when the replay runs, then B's customer and their open job are as before

## Out of scope

- A friendlier page than the plain "Something went wrong" when a page has a bug
- Emails and pushes that already waited in the outbox or queue when the backup was made
- The open jobs of an erased member or a closed business: their own replays handle those
- A Sentry adapter: the reporter is still the port
