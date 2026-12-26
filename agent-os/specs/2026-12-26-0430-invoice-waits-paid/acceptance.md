# Acceptance: a waiting invoice email follows the paid mark (B693)

Each line becomes one test with the same words. Rules: `shape.md`.

## The right copy by itself (`invoice-files.db.test.ts`)

- [x] Given a waiting unpaid invoice marked paid since, when its turn comes, then the customer gets one email, the paid copy, and `emailWaitsUntil` is null
- [x] Given a waiting paid copy whose payment was undone since, when its turn comes, then the customer gets one email that says the total is due
- [x] Given a waiting invoice that was sent as paid and undone since, when its turn comes, then the one email and its PDF say the total is due, and the saved PDF stays as sent
- [x] Given a waiting paid copy that was undone and marked paid with another method, when its turn comes, then the one email's PDF names the new method
- [x] Given a waiting invoice marked paid and undone again, when its turn comes, then the email that waited goes out and nothing new is queued
- [x] Given a waiting invoice marked paid, when its turn comes and it is held back again, then it waits again, and Resend queues nothing
- [x] Given a waiting invoice marked paid while a draft of a new version is edited, when its turn comes, then the paid copy of the sent version goes out and the draft does not change

## Never a second one

- [x] Given a waiting invoice, when it is marked paid while the provider has the email, then nothing more is queued or sent
- [x] Given a waiting invoice whose earlier try failed, when it is marked paid, then the same email goes out with the same key and words
- [x] Given an invoice email that went out, when the invoice is marked paid or undone, then nothing is queued
- [x] Given a waiting invoice, when it is marked paid while its PDF is made, then only the paid copy goes out
- [x] Given a waiting invoice marked paid, when the business is closed before its turn comes, then nothing more is queued and nothing is emailed

## Permissions

- [x] Given a signed-in caller or the API's role, when they call `documents.swap_held_email` or `documents.email_paid_mark`, then they may not: both are granted to no one
- [x] Given business B's id with A's waiting invoice, when it is read to email, then nothing is swapped

## Out of scope

- Emails that failed for good, a Resend of an invoice that went out paid (still 409 `sent_as_paid`), new words on a screen
