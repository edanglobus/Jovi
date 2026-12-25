# Shape: the owner sees an email that waits for the next day (B525)

Backlog: B525. Builds on the daily cap (B467, `2026-12-23-1045-daily-email-cap`; B526, `2026-12-24-0430-email-cap-fair`)
and on the failed mark of estimates (B532, `2026-12-23-2155-estimate-email-failed`) and invoices (B451,
`2026-12-23-0321-invoice-email-failed`).

Today an estimate or invoice held back by the cap says "Sent" and nothing else. The owner thinks the customer
has it, or presses Resend on the invoice and the customer gets two the next day.

## What is there today

| Email    | Waits in                                    | Owner sees a failure                            | Resend while it waits                               |
| -------- | ------------------------------------------- | ----------------------------------------------- | --------------------------------------------------- |
| Estimate | `platform.outbox`, `EstimateSent`           | `emailFailedAt`, web and phone                  | Queues nothing, unless the customer's email changed |
| Invoice  | `platform.queue`, `documents.email_invoice` | `emailFailedAt`, web only                       | **Queues a second one**, and both go out            |
| Receipt  | `platform.outbox`                           | nowhere (`receiptSentAt` only when it went out) | no resend                                           |
| Review   | `platform.queue`                            | nowhere                                         | no resend                                           |

So this item is estimates and invoices. Receipt and review requests are out of scope (row proposed below).

## "Tomorrow" is a UTC day

The cap opens again at 00:01 UTC: 6:01 PM in Texas, 4:01 PM in California, often **the same day**. So no
screen says "tomorrow". It says the day and time in the business's time zone.

## The mark

`emailWaitsUntil`: the time from which the held email may go out (`TryLater.at`; its turn can come up to 34 minutes later).

- Written when the cap or Resend's quota holds back the **newest** email of an estimate or invoice
- Answered only while that time is ahead. After it the email is being tried: null, as for any email on its way
- Never together with `emailFailedAt`. To a tech who added the job always null, as `emailFailedAt` (B435)
- Estimate: only while the customer can still answer. While it waits `emailChanged` is false, as the next try
  reads the saved email. No saved email any more: `emailWaitsUntil` null and `emailChanged` true, as it won't go out
- Invoice: null once replaced or erased
- No notice and no push: nothing for the owner to do

## Contract (`packages/shared/src/contract`, no new route or code)

`estimateSchema` and `invoiceSchema` each gain, after `emailFailedAt`:

`emailWaitsUntil`: UTC or null. "When today's email limit holds its last email back: it goes out by itself after this
time, so offer no resend. Null when nothing waits, and once that time has passed. Always null to a technician
who added the job (B525)"

Every answer with an estimate or invoice has it. The summaries of `resendEstimate` and `resendInvoice` say that no
second email is queued while one waits. The field is added with the red tests: it is required, so it breaks the
fakes and repos until they have it.

## Resend while it waits

- **Both**: 200 with the estimate or invoice as it is. Nothing queued, the mark stays. It still counts in the
  limits, as an estimate's does today
- **Estimate**: also when the customer's email changed meanwhile, as the next try goes to the new one
- **Invoice, marked paid or undone since the email was asked for**: the waiting one would say the wrong thing ("due on
  receipt" on a paid invoice). So a new one is queued and takes its place
- **Only the newest invoice email goes out**, as estimates do: an older one still in the queue saves its PDF, then
  is skipped with `newer_email`. It is read at the start and again right before the send. So two resends right
  after each other, before either is held, are one email too
- The guard reads the saved column, not the clock: from midnight until the try ends, a Resend still adds nothing

## Database: `20261226130000_email_waits.sql` (after `20261226030000` of #923 and `20261226120000` of #934)

`jobs.estimates` and `documents.invoices` gain `email_waits_until timestamptz`: nullable, no backfill, in `audit.columns`
as not personal. It alone does not move `updated_at` (both `set_updated_at` triggers). Start from the newest text of each:

| Function                         | Newest in        | Change                                                                                                                                                             |
| -------------------------------- | ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `documents.keep_invoice_frozen`  | `20261223221000` | lets the column move (`jobs.keep_estimate_frozen` does already)                                                                                                    |
| `jobs.estimate_email_state`      | `20261224080000` | answers `email_waits_until`, and `email_changed` by the rule above                                                                                                 |
| `documents.invoice_answer`       | `20261224001000` | answers `email_waits_until`                                                                                                                                        |
| `jobs.claim_estimate_email`      | `20261224080000` | clears the mark: each try starts clean                                                                                                                             |
| `jobs.resend_estimate`           | `20261224080000` | while it waits: answers, queues nothing                                                                                                                            |
| `documents.resend_invoice`       | `20261223221000` | the same, unless `paid_at` or `paid_undone_at` is after `email_asked_at`, or no waiting queue item of that email says the same `paid`; a new email clears the mark |
| `documents.settle_invoice_email` | `20261223221000` | sent or failed clears the mark                                                                                                                                     |
| `jobs.mark_estimate_email`       | `20261224080000` | failed clears the mark, also when no try could (parked)                                                                                                            |
| `documents.invoice_to_email`     | `20261223201000` | dropped and made again with `email_id uuid default null`; answers `newer_email`. Null (the API before): never older                                                |

New, with no caller (42501 with one), `jovi_api` only, `security definer`, `search_path = ''`:

- `documents.hold_invoice_email(business, invoice_id, email_id, until)` and
  `messaging.hold_estimate_email(business, estimate_id, email_id, until)`, the second through the door
  `jobs.hold_estimate_email` (granted to no one)
- Write only when `email_id` is the newest and it is not failed. `until` at most 25 hours ahead, as
  `platform.queue_later`. Answer `{outcome: held | unchanged}`. Safe to repeat

## API

- `sendEstimateEmail` and `emailInvoice`: on `TryLater` (cap or quota) save the mark, then throw the same `TryLater`.
  A mark that can't be saved is a `warn` line, and the email waits all the same
- Logs: ids, outcome and time only. Provider keys do not change
- `sendEstimate` and `resendEstimate` deliver in the request, so their answer has the mark at once. An invoice is
  emailed by the queue some seconds later: the mark shows at the page's next read

## Web (the failed line's place and look, no new screen)

`emailMark` (shared) gains `waiting`, after failed and before changed. A warning banner, as "email changed":

| Place                    | Words                                                                                                    |
| ------------------------ | -------------------------------------------------------------------------------------------------------- |
| Banner title             | "The email is waiting"; over a draft that fixes a sent version "Version {version}: the email is waiting" |
| Banner body              | "The email limit is reached. It goes out by itself after {time} on {day}."                               |
| Drawer card, both papers | Badge "The email is waiting"                                                                             |
| Invoice Resend pressed   | Line "The email is already waiting" in place of "Emailing it again to {email}"                           |

- Day and time in the business's zone, by `formatDate` and `formatTime`
- No Resend in the banner. The invoice's own Resend button stays: after Mark paid it does send the paid copy.
  Its line goes by the answer: `emailWaitsUntil` set means nothing new was queued

## Phone

Only words in slots that exist: `EmailProblem` on the estimate screen and the line of the estimate card on a job. Two
new strings (title and body), as `emailMark` is shared and the phone would else say "email changed". No Resend
there. The phone has no invoice screen. Under 1 KB of the 16 KB left; `pnpm verify` checks the cap

## Our defaults

- The exact time, not "tomorrow"
- No notice to the owner

## Known limits

- A Resend in the moment between that second read and the provider's answer still sends both
- An invoice's history still says "Sent by email" at the send time, as it does for a failed one
- Emails that already wait when this ships show the mark only if they are held again
- Email removed while it waits, then the same address added again after the next try skipped it: no mark and no
  Resend. A new version sends it. So it is today

## Out of scope

- Receipt and review request. Proposed row: "The owner sees on a done job that the receipt email waits or failed, and
  that the review request waits (B525)", F6, F16
- The limit's size, a paid email plan, "send now"

## Open PRs

- #920 (Edan) changes two import lines of `estimate-email.ts` and of `estimate.page.ts`, not these functions. #916 changes
  `jobs_table` only. All share `openapi.yaml`, #916 and #918 also `apps/web/src/i18n/en.ts`: keep both sides, run `pnpm contract`
- #910, #912, #923: no overlap beside `openapi.yaml`
