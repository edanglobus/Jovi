# Shape: a done job says when its emails wait (B692)

Backlog: B692. The receipt and review request half of `2026-12-25-1901-email-waits-for-tomorrow` (B525), with the panel part
of `2026-12-26-0012-customer-not-told` (B686) as the pattern.

A done job emails the customer a receipt at once and a review request 2 hours later. When the day's email limit holds one
back, or the receipt fails, nobody sees it today. Now the job says it.

## What is there today

| Email          | Waits in                                     | Saved                                                       |
| -------------- | -------------------------------------------- | ----------------------------------------------------------- |
| Receipt        | `platform.outbox`, `JobDone`                 | `messaging.receipt_sends.sent_at`, only when it went out    |
| Review request | `platform.queue`, `messaging.review_request` | `messaging.review_requests`: that it is planned, no outcome |

## The marks

- **Receipt waits**: our cap or Resend's quota held it back. Answered only while that time is ahead (as B525) and the receipt
  would still go: not once it was sent, an invoice was emailed instead, or the customer has no saved email any more
- **Receipt failed**: the provider refused it, the business has no postal address, or the outbox gave up. Not when there was
  nothing to send (no email saved, or invoiced). Gone when a later run sends it or is held back (then it waits), or once an invoice was emailed
- **Review request waits**: held back in the same way, only while it would still go. It is never sent more than 24 hours after the
  close, so when the time it waits for is later than that, there is no mark: "it goes out by itself" would be wrong
- A failed review request says nothing: the row doesn't ask, and there is nothing to do
- Waiting and failed never come together on a receipt. No notice, no push, no Resend (there is none for these emails)

## Who sees it

`getJobDetail` only: `job.view_all`, and `customer.view` as for `customerNotTold`. Without it, or with the customer erased, all three
are null. A tech never reads this answer, so nothing tells a tech if the business knew the customer (B435).

## Contract (no new route, no new error)

`jobDetailSchema` in `packages/shared/src/contract/jobs.ts`, route `getJobDetail`:

| Field                     | Type                    |
| ------------------------- | ----------------------- |
| `receiptWaitsUntil`       | UTC or null, `optional` |
| `receiptFailedAt`         | UTC or null, `optional` |
| `reviewRequestWaitsUntil` | UTC or null, `optional` |

The API always sends them. Optional as `customerNotTold`, for a copy saved by an older app; missing counts as null.
`receiptSentAt` stays in `getJobMoney`.

## Data (migration `20261227050000_receipt_email_waits.sql`; look for a newer one first)

- `messaging.receipt_sends`: `sent_at` may be null now; new `waits_until`, `failed_at` (timestamptz, null). Still one row per job, now
  written at its first outcome, and with exactly one of the three set (a check, added `not valid` and validated in
  `20261227050100_validate_receipt_email_waits.sql`). `messaging.review_requests`: new `waits_until`. All in `audit.columns`, not personal. No backfill
- `messaging.mark_receipt_sent(business, job)`: same signature and grants. Sets `sent_at` on the row when it has none (the first
  time stays) and clears both marks. New: 42501 with a caller, and nothing written when the job is not a live done job of that business,
  as the three below
- New, `jovi_api` only, 42501 with a caller, `security definer`, `search_path = ''`, safe to repeat, and writing nothing when the job
  is not a live done job of that business (door `jobs.receipt_job`):
  - `messaging.hold_receipt(business, job, until)`: not once sent; clears a failure, because a run after it that is held back goes out by itself
  - `messaging.mark_receipt_failed(business, job)`: not once sent; clears the wait, keeps the first time
  - `messaging.hold_review_request(business, job, until)`: only an existing planned row
  - `until` null or more than 25 hours ahead: 22023, as `platform.queue_later`
- Outbox gave up: trigger `messaging.receipt_gave_up` on `platform.outbox`, `after update of state`, when `JobDone` turns `failed`. It marks
  the receipt failed, only when `messaging.receipt_email` says there was one to send, inside its own `exception` block (a warning with the `sqlstate` only), so an error in it does
  not stop `platform.event_failed` (a statement timeout is not caught). No new queue kind: unlike B532 there is nobody to tell
- `messaging.done_job_emails(business, job)`: answers `{receipt_waits_until, receipt_failed_at, review_request_waits_until}` by the rules above.
  Whether an email would still go is asked from `messaging.receipt_email` and `messaging.review_request_email`, the facts the
  sends use, never written a second time (plus: a postal address is there, and for the review request not unsubscribed)
- `jobs.job_detail`: the three keys, only on a done job with the contact. Its newest text is in `20261226190000`; nothing else changes
- The doors and the trigger function are granted to no one

## API (`modules/messaging`, `modules/jobs`)

- `sendReceipt`: on `TryLater` (cap or quota) saves the wait, then throws the same `TryLater`. Refused by the provider, or no
  postal address: marks it failed. A wait that can't be saved is a `warn` line and the email waits all the same; a failed mark
  that can't be saved throws, so the outbox tries again (as `sendEstimateEmail`)
- `sendReviewRequest`: the wait, in the same way
- Logs: ids, reason and error only. Provider keys and bodies do not change

## Web: the job panel (no picture; the panel's own parts, as B686)

A `DrawerSection` "Emails" on a done job, after the close photo and before the Estimate and Invoice cards. Not there when all is well.

| State                | Badge                             | Line under the badges                                                                |
| -------------------- | --------------------------------- | ------------------------------------------------------------------------------------ |
| Receipt waits        | "The receipt email is waiting"    | "The email limit is reached. It goes out by itself after {time} on {day}." (B525's)  |
| Review request waits | "The review request is waiting"   | the same                                                                             |
| Both wait            | both badges                       | once: "The email limit is reached. They go out by themselves after {time} on {day}." |
| Receipt failed       | "The receipt email didn't go out" | none; the review request's own line when that waits                                  |

- Warning badges for waiting, error for failed, as on the Estimate and Invoice cards. Day and time in the business's zone, never
  "tomorrow". Both waiting always have the same time (the next UTC midnight); should they differ, the later one shows
- The formatting of `{time} on {day}` is shared with `WaitingEmail` in `features/ui`, not copied
- Read when the panel opens and when the window gets the focus back, as today

## Phone: Past job

Only words in the line that says "Done · receipt sent" today (B319), from `getJobDetail`, which the screen already reads. Sent wins over
failed, failed over waiting:

- "Done · receipt email is waiting"
- "Done · receipt email didn't go out"

Two strings, well under 1 KB of the bundle. The review request has no place in the phone's design: proposed row below.

## Autopilot defaults (Edan can change)

- A part of its own and not a banner: a full day would else put two yellow banners over every job closed that evening
- The phone line has no time; the web has it
- A business with no postal address sees "didn't go out" on each done job with a customer email, as on its estimates

## Known limits

- A review request due just after midnight UTC and held that day is more than 24 hours late the next day and is never sent, as
  today. The job doesn't say so
- Emails that already wait or failed when this ships have no mark, unless they are tried again
- After {time} its turn can take up to 34 minutes (B526). Until it is sent the job says nothing

## Out of scope

- Resend or "send now" for a receipt or review request; a notice; a failed review request; the size of the limit
- Phone, proposed row: "Phone: Past job says that the review request waits (#966)", F6, Mobile, needs a design
