# Shape: the receipt goes out only when the owner sends it (B717)

Edan, 2026-12-26, on issue #802: "A customer will get a receipt only if the owner will send to him the receipt."
That is for every closed job, not only one closed early. Today the close sends it by itself (B126).

## What changes

- A done close sends no receipt. The review request stays as it is: 2 hours later, not after an early close
- The owner opens a done job and presses **Send receipt**. Also for a job closed early, and for an old one
- No saved email: the owner types it there, and it is saved on the customer
- After it went out the owner can send it again. It says where it stands: on its way, waits (B692), failed, or sent and when
- A job whose invoice was emailed gets no receipt, as today: the invoice is its document, so there is no button

## Contract

`sendReceipt`, POST `/v1/jobs/{jobId}/send-receipt`, tag `messaging`, idempotent. Access
`job.change_amount_after_close`: the owner's key for a done job, as `undoInvoicePaid`. A tech never sends one.

| Body            | Rule                                                                             |
| --------------- | -------------------------------------------------------------------------------- |
| `businessId`    |                                                                                  |
| `customerEmail` | optional; saved on the customer first, replaces a saved one (needs `job.create`) |

Answer 200 `{ receipt }`. `receipt` is also on `getJobDetail` (optional there, null unless done and with `customer.view`):

| Field      | Meaning                                                                |
| ---------- | ---------------------------------------------------------------------- |
| `to`       | the customer's saved email, or null                                    |
| `invoiced` | an invoice was emailed, so no receipt can be sent                      |
| `askedAt`  | when the owner last pressed Send; null when never                      |
| `sentAt`   | when it went out; null while on its way, waiting, failed or never sent |

`receiptWaitsUntil` and `receiptFailedAt` (B692) stay where they are.

Errors: 404 `not_found`; 409 `illegal_status_change` (not done); 409 `job_invoiced`; 422 `no_customer_email`; 422
`no_business_address`; 429 `rate_limited` (5 an hour per job, 10 per address, 30 per person, as invoices).

A send while one is on its way or waits for tomorrow answers 200 and queues nothing, so two presses are one email. An
email given with it is not saved: the first one may have gone out already.

## Data

- `messaging.receipt_sends.asked_at`. Pressing Send sets it and clears the outcome before, so the row has at most one
  outcome, and none only when it was asked for
- `messaging.ask_receipt(business, job, email)` (`jovi_api`, rights checked live) writes `JobDone` with a `sendId`. The listener, the
  daily cap and the marks stay. The `sendId` is in the email's idempotency key, so sending again is a new email
- The trigger `queue_receipt` goes away. `JobDone` rows already waiting still send
- The receipt page works for 7 days from the close or from the last send, whichever is later. Else a receipt sent on day 8
  would open an expired page
- The link carries the hash of the address it was mailed to, as an estimate link (B533). Once the customer's saved email
  is another one it shows as expired, so sending again never opens a link that went to a wrong address. A link mailed
  before B717 has no hash: its 7 days count from the close only
- A receipt that a close queued before this shipped still goes out and counts as asked for, so there is no second one
- The saved answer of an `Idempotency-Key` holds the job's id only, never the address: it would outlive an erased customer

## Screens (existing parts, no new design)

- Web: a "Receipt" section in the panel of a done job, under Money. Phone: a "Receipt" card on Past job, above the timeline
- The words on the close forms and New job that promise a receipt by itself change

## Decided here (small, easy to change)

- The right is `job.change_amount_after_close`, no new one: like Undo paid it is the owner's right on a done job, and
  only owners hold it. A manager role that should do one and not the other needs its own right then
- An email typed here needs `job.create` too, as at a close. No role has the first right without it today
- Only the owner's key sends. The tech who closed can't
- A receipt asked for whose email is gone when it runs is marked failed, so the owner sees it
