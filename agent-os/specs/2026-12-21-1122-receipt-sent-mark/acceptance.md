# Acceptance: Past job timeline marks "receipt sent" (B319)

Each line becomes one test with the same words. Tests are written before code. Messaging lines:
`receipt.test.ts` (fakes) and `receipt.repo.db.test.ts` (real Postgres); API lines:
`job-money.routes.test.ts` and `job-money.routes.db.test.ts`; phone lines: `past-job.test.ts`.
Sources: product spec F6 (receipt email only when the customer gave an email), product spec 1
(every job saved with its receipt), F3; design 73:4165 ("Closed · receipt sent"), 268:9504.

## Messaging: the receipt send is saved

- [ ] Given a done job whose customer gave an email, when the JobDone listener sends the receipt, then the job is marked receipt sent after the send
- [ ] Given a done job whose customer gave no email, when the listener runs, then no receipt sent mark is saved
- [ ] Given a suppressed (unsubscribed) address, when the listener sends the receipt, then the job is marked receipt sent (a receipt still goes out)
- [ ] Given the provider refuses the send for good (not retried), when the listener runs, then no receipt sent mark is saved
- [ ] Given the provider is unavailable, when the listener runs, then no mark is saved and the listener throws so the outbox retries
- [ ] Given saving the mark fails, when the listener runs, then it throws so the outbox retries
- [ ] Given the same JobDone twice, when the listener sends both times, then one mark is saved, with the first time
- [ ] Given a mark for a job of business A, when business B's job with the same id is read, then it has no mark

## API: getJobMoney

- [ ] Given a done job whose receipt email was sent, when the owner asks for its money, then `receiptSentAt` is the time it was sent
- [ ] Given a done job with no receipt sent, when the owner asks, then `receiptSentAt` is null and the rest of the money is as before

## Phone: Past job Timeline card

- [ ] Given a done job whose money answer has `receiptSentAt`, when Past job shows, then the close line reads "Closed · receipt sent" with the close time
- [ ] Given `receiptSentAt` is null, when Past job shows, then the close line reads "Closed"
- [ ] Given the money call is loading or failed, when Past job shows, then the close line reads "Closed" and the other lines are as before
- [ ] Given `receiptSentAt` is set, when Past job shows, then only the close line changes (created, accepted, on the way, arrived read as before)

## Permissions

- [ ] Given an owner of business A, when they ask for the money of a business B job with a receipt sent, then the answer is 404 `not_found`
- [ ] Given a tech, when they ask for the money of their own done job, then the answer is 403 `permission_denied`
- [ ] Given the app's roles (`authenticated`, `anon`), when they read `messaging.receipt_sends` or run its functions, then they are refused (RLS on, no grant)

## Out of scope

- A "receipt not sent" or "receipt failed" line, or resending the receipt from Past job: the
  design draws only the sent case; a product call if wanted (needs-edan)
- Marking jobs closed before B319 (nothing was saved; they read "Closed")
- The receipt sent mark on the web job drawer or Owner job
- On-the-way and review request emails on the timeline
- The download button of 73:4165 (needs-edan #582)
