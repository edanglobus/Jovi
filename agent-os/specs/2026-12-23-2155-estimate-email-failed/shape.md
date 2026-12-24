# Shape: an estimate email that failed, or went to an old address (B532)

Today a sent estimate always says "Sent". When its email failed for good only the error log knows. When the
customer's email is corrected after the send, the link we mailed is dead (B533) and nobody is told. Now the
estimate says both, a failure also tells the owner, and one Resend cures both. As B451 and B336 did for invoices.

## The two marks

| Mark            | When                                                                                               | Who is told            |
| --------------- | -------------------------------------------------------------------------------------------------- | ---------------------- |
| `emailFailedAt` | the outbox gave up (10 tries), the provider refused the email, or the business has no address left | mark and notice        |
| `emailChanged`  | the customer's saved email is not the one last emailed to (corrected or removed)                   | mark: the owner did it |

- Only while the customer can still answer (`jobs.estimate_for_customer` says `sent`): else null and false
- **Tech who added the job** (B435): always null and false. A mark would tell if the business knew the customer.
  Another tech reads both on their own job, but no address
- **Waiting is not failing**: an email over the daily cap (B467) stays `waiting` in the outbox, so no mark
- **Only the newest email counts**, for sending too: an older one that was still waiting is skipped, so a resend
  never adds a second email to one that waits for tomorrow

## Contract (written with this spec)

- `estimateSchema`: `emailFailedAt` (UTC or null), `emailChanged` (boolean), on every estimate answer. The repo answers null
  and false until the build
- `resendEstimate`: POST `/v1/estimates/{estimateId}/resend`, `job.close`, Idempotency-Key, `{businessId}`, 200 `{estimate}`

| Refused | Codes                                                                                                                   |
| ------- | ----------------------------------------------------------------------------------------------------------------------- |
| 404     | `not_found`                                                                                                             |
| 409     | `job_closed`, `estimate_draft`, `estimate_replaced`, `already_decided` (also another version), `estimate_expired` (new) |
| 422     | `no_customer_email`, `no_business_address`                                                                              |
| 429     | `rate_limited`: one count with `sendEstimate` (5 an hour per job, 10 per address, 30 per person)                        |

- **It emails only when a mark is there.** Else it answers 200 with the estimate and queues nothing: the email is out or on
  its way. So a double press, two tabs or two people never send two to one address, whatever their keys
- Every new press counts in the limits, needed or not: a count that skips some would tell a tech what the mark hides
- Same version, lines, price and `validUntil`. The link is a new one only when the address is
- Category `estimate_email_failed`: `owner`, own switch, push channel `jobs`, after `invoice_email_failed`. Words **"Estimate
  email failed"** in both `i18n/en.ts` and `push/words.ts`. No customer, address or amount in the row, push, queue or log
- Phone: a tap opens the owner's job screen, as the invoice notice. An app from before shows a plain "Notification" (B511),
  an older API leaves the row out (B527): both are built, only a test each

## Database: `20261224080000_estimate_email_failed.sql`

`jobs.estimates` gains `last_email_id uuid`, `email_failed_at timestamptz`, `emailed_inbox text` (hex of `messaging.email_hash`
of the address last emailed; **personal** in `audit.columns`, cleared by `jobs.erase_customer_details`, never logged or answered).
All nullable, no backfill. `keep_estimate_frozen` lets them move already. The three alone do not move `updated_at` (trigger's
`when`): a mark set in the background would make "mark approved" answer `estimate_changed`.

Start from the newest texts; new functions are `security definer`, no caller (42501 with one) unless said:

- `jobs.send_estimate` (`20261224000000`): new `last_email_id`, `emailed_inbox` of the saved email; `emailId` in `EstimateSent`
- `jobs.resend_estimate(business, estimate_id)`: as the caller, rights and lock order of the send. When needed: new
  `last_email_id`, `emailed_inbox`, mark cleared, another `EstimateSent`. A 429 undoes all of it
- `messaging.estimate_email` (`20261224020000`), dropped and made again with `email_id uuid default null` (the API before calls with
  two), not `stable` any more. Skips `newer_email`. In the same call it saves the hash of the address it answers through the door
  `jobs.claim_estimate_email`: a correction before the first email needs no resend, and a resend after it sees it is on its way
- Trigger on `platform.outbox`, `EstimateSent` becomes `failed`: plans queue item `messaging.estimate_email_failed`
  {estimateId, emailId}. Only plans, as B451's. No `platform.queue_kinds` row
- `messaging.settle_estimate_email(business, estimate_id, email_id, failed)`, `jovi_api`: job lock first (`jobs.lock_for_notice`), then one
  update through the door `jobs.mark_estimate_email`; tells the `job.view_all` holders only when the mark was set. Answers as
  `settle_invoice_email`. `email_id` null (queued before this): counts only while `last_email_id` is null
- `jobs.estimate_answer` (`20261223000000`): both marks, by one helper `jobs.estimate_email_state`, granted to no one
- `messaging.is_category` (`20261224000000`), `jobs.erase_customer_details` (`20261223213200`)

## API

- Listener: sends, then settles false (clears the mark after a rerun by ops that worked; else writes nothing). Refused, or skipped with
  `no_address`: settles true. A settling error throws; the retry has the same key and body, so one email
- **Provider key** `estimate-<emailId>-<short digest of emailId and inbox>`: the same for a retry, another for a new address, so a
  correction between two tries still mails (fixes B533's first known limit). No `emailId`: `estimate-<estimateId>`, as before.
  The cap counts by it too, so a resend counts as one more email of the day
- `sendEstimate` and `resendEstimate` deliver in the request, so they answer the estimate as read after that: a refusal shows at once

## Web (`features/estimates` only; pattern: `InvoiceNotices`, `InvoiceCard`)

- One banner above the items. Failed (it wins): error "The email didn't go out". Changed: warning "The customer's email
  changed", body "The link we sent doesn't work anymore. Resend it to the new address." Action Resend, also when the page shows a draft and
  the version before it has the mark (the banner names it)
- No saved email now: no Resend, "This customer has no email. Add one to send the estimate."
- After: "Emailing it again to {email}" ("Emailing it again" when it is not known), unless the answer has the mark again. Not "sent": it may wait for tomorrow
- Key: `["resend", id, emailFailedAt, email]`, so a retry after a lost answer keeps it and a new address gets another
- Drawer card: badge "The email didn't go out" or "Customer's email changed"
- `estimateActions` (shared) gains `resend`, which B485 can use

## Our defaults

- No Resend while nothing is wrong ("I can't find it"): a new version does that, as today. Easy to open later with a wait
- No notice for a corrected email: the owner just did it. The customer form (open PR #841) doesn't say it either
- "Failed" can be wrong once (settling failed after a good send, or the provider refused a retry whose first try it took). A resend sends a second copy

## Known limits

- Estimates emailed before this ships never show `emailChanged`. The pilot has not started
- Minutes of a deploy: the old API may deliver a resend with the old key, without settling it. It also has no handler for
  `messaging.estimate_email_failed`, so it can use up that item's tries: then no mark and no notice
- An event queued before this ships has no `emailId`, so its key is the old one: a correction plus a Resend may mail the new
  address twice
- A tech who added the job reads no mark, but a resend that emails takes longer than one that doesn't: its time can hint at one
- Mailed to A, corrected to B and resent, then back to A: a Resend mails A again, on purpose, as the last email went to B

## Out of scope

- Phone estimate screens (B485). "Waits for tomorrow" on the estimate (B525 should name estimates too)
- Bounces the provider reports later. Invoice emails and receipt links after a correction
