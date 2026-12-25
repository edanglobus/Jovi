# Acceptance: the owner sees an email that waits (B525)

Each line becomes one test with the same words.

## Mark

- [x] Given a full day, when an estimate is sent, then the answer has `emailWaitsUntil` one minute past the next UTC midnight and `emailFailedAt` null
- [x] Given a full day, when an invoice is sent and the queue runs, then `getInvoice` and `getJobInvoice` answer `emailWaitsUntil` one minute past the next UTC midnight
- [x] Given Resend's quota is used up, when an estimate or invoice email is tried, then it has `emailWaitsUntil` too
- [x] Given a waiting email, when it goes out the next day, then `emailWaitsUntil` and `emailFailedAt` are null
- [x] Given a waiting email, when it fails for good the next day, then `emailFailedAt` is set, `emailWaitsUntil` is null and the owner is told once
- [x] Given a saved wait whose time has passed, when the estimate or invoice is read, then `emailWaitsUntil` is null
- [x] Given an estimate or invoice email with room in the day, when it goes out, then `emailWaitsUntil` was never set
- [x] Given a mark that can't be saved, when an email is held back, then it still waits, no try is spent and one warning is logged without address or name
- [x] Given an older email, when it is held back, then the newest one's mark does not change
- [x] Given only the mark changes, then `updatedAt` stays
- [x] Given a waiting estimate, when it is decided, replaced or expired, or its job closed, then `emailWaitsUntil` is null
- [x] Given a waiting invoice, when it is replaced or its customer erased, then `emailWaitsUntil` is null

## Resend

- [x] Given a waiting estimate, when Resend is asked, then it answers 200 with the mark, no event is added, and one email goes out the next day
- [x] Given a waiting estimate whose customer's email changed, when it is read, then `emailChanged` is false; a Resend adds nothing, and the one email goes to the new address
- [x] Given a waiting estimate whose customer's email was removed, when it is read, then `emailWaitsUntil` is null and `emailChanged` is true
- [x] Given a waiting invoice, when Resend is asked twice with two keys, then both answer 200 with the mark, nothing is queued, and one email goes out the next day
- [x] Given a waiting invoice whose time has passed but which is not sent yet, when Resend is asked, then nothing is queued
- [x] Given a waiting unpaid invoice marked paid since, when Resend is asked, then a new email takes its place and the customer gets only the paid copy
- [x] Given a waiting paid invoice whose payment was undone since, when Resend is asked, then the customer gets only the unpaid one
- [x] Given a waiting unpaid email of an invoice marked paid while it was asked for, when Resend is asked, then a paid one takes its place
- [x] Given a waiting invoice whose email is no longer in the queue, when Resend is asked, then a new one is queued
- [x] Given an invoice email whose PDF is being made, when a newer one is asked for or the invoice is replaced or erased, then the older is not sent
- [x] Given two resends of an invoice before either is tried, when the queue runs, then one email goes out and the older is skipped with `newer_email`, its PDF saved
- [x] Given a failed invoice or estimate on a full day, when it is resent, then `emailFailedAt` is null and `emailWaitsUntil` is set once the email is tried
- [x] Given an invoice email that went out, when Resend is asked, then a new one is queued as today

## Web

- [x] Given a waiting estimate or invoice, when its page shows, then a warning banner says "The email is waiting" with the day and time in the business's zone, and has no Resend
- [x] Given a business in Texas and a wait until 00:01 UTC, when the banner shows, then it says 6:01 PM of the day before that UTC day
- [x] Given a draft over a version whose email waits, when the page shows, then the banner names that version
- [x] Given a waiting estimate or invoice, when the job drawer opens, then its card has the badge "The email is waiting"
- [x] Given a waiting invoice, when Resend is pressed and the answer still has the mark, then the line says "The email is already waiting"
- [x] Given a failed estimate, when Resend is pressed and the answer has `emailWaitsUntil`, then the waiting banner takes the failed one's place and no line says it was emailed

## Phone

- [x] Given a waiting estimate, when its screen or the job's card shows, then the line where a failure shows says "The email is waiting", with no Resend

## Permissions

- [x] Given the tech who added the job, when they read, send or resend its estimate or invoice, then `emailWaitsUntil` is null
- [x] Given another tech on their own job, when they read its estimate or invoice, then they see `emailWaitsUntil`
- [x] Given an owner of business B, when they read or resend A's waiting estimate or invoice, then 404 and nothing is queued
- [x] Given a signed-in caller, when they call `documents.hold_invoice_email` or `messaging.hold_estimate_email`, then 42501; `jobs.hold_estimate_email` is granted to no one
- [x] Given business B's id with A's invoice or estimate, when an email is held, then nothing changes
- [x] Given a time more than 25 hours ahead, when an email is held, then it is refused

## Deploy

- [x] Given the API before this, when it calls `documents.invoice_to_email` without an email id, then it answers as before

## Out of scope

- Receipt and review request emails, a notice or push, "send now", the size of the limit
