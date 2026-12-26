# Acceptance: a done job says when its emails wait (B692)

Each line becomes one test with the same words.

## Marks (database)

- [ ] Given a done job, when its receipt is held, then `getJobDetail` answers `receiptWaitsUntil` with that time and the other two null
- [ ] Given a held receipt, when it goes out, then `receiptWaitsUntil` and `receiptFailedAt` are null and `receiptSentAt` is set
- [ ] Given a held receipt, when it fails for good, then `receiptFailedAt` is set and `receiptWaitsUntil` is null
- [ ] Given a held receipt or review request whose time has passed, when the job is read, then its wait is null
- [ ] Given a held receipt, when an invoice was emailed or the customer's email was removed since, then `receiptWaitsUntil` is null
- [ ] Given a failed receipt, when an invoice was emailed since, then `receiptFailedAt` is null
- [ ] Given a receipt that went out, when a late hold or failure comes, then nothing changes; the first `sent_at` stays
- [ ] Given a failed receipt whose event is run again and sent, then `receiptFailedAt` is null and `receiptSentAt` is set
- [ ] Given a `JobDone` event the outbox gives up on, then `receiptFailedAt` is set; another event, or a failed try that will be tried again, sets nothing
- [ ] Given the mark can't be saved when the outbox gives up, then the event is still `failed` and nothing is thrown
- [ ] Given a done job, when its review request is held, then `reviewRequestWaitsUntil` is that time
- [ ] Given a review request held until more than 24 hours after the close, then `reviewRequestWaitsUntil` is null
- [ ] Given a held review request, when the customer unsubscribed, the email was removed or the Place ID is gone, then it is null
- [ ] Given a done job with nothing held or failed, or a job that is not done, then all three are null

## Sending (API)

- [ ] Given a full day or Resend's quota used up, when the receipt is tried, then the wait is saved with the time of the `TryLater` and the same `TryLater` is thrown
- [ ] Given a full day or Resend's quota used up, when the review request is tried, then the same happens for it
- [ ] Given a wait that can't be saved, then the email still waits and one warning is logged with no address or name
- [ ] Given the provider refuses the receipt, or the business has no postal address, then the receipt is marked failed
- [ ] Given the provider is down, then nothing is marked and the error is thrown, so it is tried again
- [ ] Given no saved email, or an invoice emailed instead, then nothing is marked
- [ ] Given a saved answer without the three fields, when it is read, then it is valid

## Web: the job panel

- [ ] Given a waiting receipt, then the part "Emails" says "The receipt email is waiting" and "The email limit is reached. It goes out by itself after {time} on {day}." in the business's zone
- [ ] Given a business in Texas and a wait until 00:01 UTC, then the line says 6:01 PM of the day before that UTC day
- [ ] Given a waiting review request, then it says "The review request is waiting" with the same line
- [ ] Given both wait, then both badges show with one line, "They go out by themselves after {time} on {day}."
- [ ] Given a failed receipt, then it says "The receipt email didn't go out" with no line; with a waiting review request, its badge and line too
- [ ] Given none of the three, or fields that are missing, then there is no "Emails" part
- [ ] Given the part shows, then it has no button

## Phone: Past job

- [ ] Given a waiting receipt, then the close line says "Done · receipt email is waiting"
- [ ] Given a failed receipt, then it says "Done · receipt email didn't go out"
- [ ] Given a receipt that went out, then it says "Done · receipt sent" also when an older copy of the job still has a mark
- [ ] Given fields that are missing, then the close line reads as before

## Permissions

- [ ] Given `job.view_all` without `customer.view`, or an erased customer, when the job is read, then all three are null
- [ ] Given a tech, when they ask for the detail, then they are refused as before
- [ ] Given an owner of business B, when they read A's job, then 404
- [ ] Given business B's id with A's job, or a job that is not done, when a receipt or review request is held or failed, then nothing is written
- [ ] Given a signed-in caller, when they call `hold_receipt`, `mark_receipt_failed` or `hold_review_request`, then 42501; `done_job_emails` and `receipt_gave_up` are granted to no one
- [ ] Given a time that is null or more than 25 hours ahead, when an email is held, then it is refused (22023)

## Out of scope

- Resend, a notice, a failed review request, the review request on the phone, the size of the limit
