# Acceptance: a done job says when its emails wait (B692)

Each line becomes one test with the same words.

## Marks (database)

- [x] Given a done job, when its receipt is held, then `getJobDetail` answers `receiptWaitsUntil` with that time and the other two null
- [x] Given a held receipt, when it goes out, then `receiptWaitsUntil` and `receiptFailedAt` are null and `receiptSentAt` is set
- [x] Given a held receipt, when it fails for good, then `receiptFailedAt` is set and `receiptWaitsUntil` is null
- [x] Given a held receipt or review request whose time has passed, when the job is read, then its wait is null
- [x] Given a held receipt, when an invoice was emailed or the customer's email was removed since, then `receiptWaitsUntil` is null
- [x] Given a failed receipt, when an invoice was emailed since, then `receiptFailedAt` is null
- [x] Given a receipt that went out, when a late hold or failure comes, then nothing changes; the first `sent_at` stays
- [x] Given a failed receipt whose event is run again and sent, then `receiptFailedAt` is null and `receiptSentAt` is set
- [x] Given a failed receipt whose event is run again and held back, then `receiptWaitsUntil` is set and `receiptFailedAt` is null
- [x] Given a `JobDone` event the outbox gives up on, then `receiptFailedAt` is set; another event, or a failed try that will be tried again, sets nothing
- [x] Given a customer with no saved email, or an invoice emailed instead, when the outbox gives up on `JobDone`, then nothing is marked
- [x] Given the mark can't be saved when the outbox gives up, then the event is still `failed` and nothing is thrown
- [x] Given a done job, when its review request is held, then `reviewRequestWaitsUntil` is that time
- [x] Given a review request held until more than 24 hours after the close, then `reviewRequestWaitsUntil` is null
- [x] Given a held review request, when the customer unsubscribed, the email was removed or the Place ID is gone, then it is null
- [x] Given a done job with nothing held or failed, or a job that is not done, then all three are null

## Sending (API)

- [x] Given a full day or Resend's quota used up, when the receipt is tried, then the wait is saved with the time of the `TryLater` and the same `TryLater` is thrown
- [x] Given a full day or Resend's quota used up, when the review request is tried, then the same happens for it
- [x] Given a wait that can't be saved, then the email still waits and one warning is logged with no address or name
- [x] Given the provider refuses the receipt, or the business has no postal address, then the receipt is marked failed
- [x] Given the provider is down, then nothing is marked and the error is thrown, so it is tried again
- [x] Given no saved email, or an invoice emailed instead, then nothing is marked
- [x] Given a saved answer without the three fields, when it is read, then it is valid

## Web: the job panel

- [x] Given a waiting receipt, then the part "Emails" says "The receipt email is waiting" and "The email limit is reached. It goes out by itself after {time} on {day}." in the business's zone
- [x] Given a business in Texas and a wait until 00:01 UTC, then the line says 6:01 PM of the day before that UTC day
- [x] Given a waiting review request, then it says "The review request is waiting" with the same line
- [x] Given both wait, then both badges show with one line, "They go out by themselves after {time} on {day}."
- [x] Given a failed receipt, then it says "The receipt email didn't go out" with no line; with a waiting review request, its badge and line too
- [x] Given none of the three, or fields that are missing, then there is no "Emails" part
- [x] Given the part shows, then it has no button

## Phone: Past job

- [x] Given a waiting receipt, then the close line says "Done · receipt email is waiting"
- [x] Given a failed receipt, then it says "Done · receipt email didn't go out"
- [x] Given a receipt that went out, then it says "Done · receipt sent" also when an older copy of the job still has a mark
- [x] Given fields that are missing, then the close line reads as before

## Permissions

- [x] Given `job.view_all` without `customer.view`, or an erased customer, when the job is read, then all three are null
- [x] Given a tech, when they ask for the detail, then they are refused as before
- [x] Given an owner of business B, when they read A's job, then 404
- [x] Given business B's id with A's job, or a job that is not done, when a receipt or review request is held, or a receipt failed or sent, then nothing is written
- [x] Given a signed-in caller, when they call `hold_receipt`, `mark_receipt_failed`, `mark_receipt_sent` or `hold_review_request`, then 42501; `done_job_emails` and `receipt_gave_up` are granted to no one
- [x] Given a time that is null or more than 25 hours ahead, when an email is held, then it is refused (22023)

## Out of scope

- Resend, a notice, a failed review request, the review request on the phone, the size of the limit
