# Shape: daily cap on customer and invite emails (B467)

Resend's free plan stops **all** our email after 100 a day, login codes too. Today nothing limits
receipts, reviews and invoices over a day, so one busy day (or one abused account) locks everyone out.
Builds on B178 (shared counters), B477 (invites, 20 a day), B455 (invoices per address), B411 (codes).

## The provider's limit (resend.com, read on 2026-12-23)

- **Free: 100 emails a day and 3,000 a month**, per UTC calendar day. Emails received at Resend count too
  (we use none). Over it: 429 `daily_quota_exceeded`; Resend does not queue or retry
- **Pro, $20 a month: 50,000 a month, no daily limit**. We plan on Free (`reference/infrastructure.md`)

## The numbers

All in one new file, `apps/api/src/platform/email-cap.ts`. No env: every environment is on Free. A
plan that differs per environment is the day they become validated env.

| Part of the 100                                    | A day | Blocked by this cap |
| -------------------------------------------------- | ----- | ------------------- |
| Codes: sign up, reset, email change, delete (B132) | 50    | never               |
| Spare: "your email was changed" notices, surprises | 10    | never               |
| **Counted emails (this spec)**                     | 40    | yes                 |

| Counted emails                                   | All businesses | One business |
| ------------------------------------------------ | -------------- | ------------ |
| Receipt, invoice                                 | 40             | 30           |
| On the way, review request, invite, app feedback | 30             | 20           |

- **One count, two heights.** Both rows count into the same two counters; the second row stops 10
  earlier. So the last 10 of a day are only for what a customer paid for
- **30 for one business**: about 10 jobs a day with three emails each, and it can't use up everyone's 40
- `EMAIL_CODES_PER_DAY` (50) moves here, and one test checks codes + spare + counted is at most 100
- Feedback from the help screen counts too: it goes to us, but 30 a day per business could
  use up the codes' share. A code never reads or writes these counters
- The older limits stay: 20 invites per business and 3 per address, 5, 10 and 30 invoices an hour

## The day

The UTC calendar day, as Resend and the code cap use. It ends at 7 or 8 pm in New York, 4 or 5 pm in Los
Angeles, so most waiting emails still arrive the same evening.

## Counting

`RateLimits.take` as it is, no new table. The day is part of the key, so a fixed window that starts at
the first hit still gives a calendar day:

| Check, in this order | Key                         | Limit    |
| -------------------- | --------------------------- | -------- |
| `email_once`         | day + email idempotency key | 1        |
| `email_per_business` | day + business id           | 30 or 20 |
| `email_total`        | day                         | 40 or 30 |

- **All or nothing**, rows locked in order: two instances at once never pass the cap together
- **A retry counts once**: `email_once` is full, so the email was counted today and goes on to the send.
  A try on the next day counts on that day, as Resend does
- **Counted before the send**, in its own transaction. A failed send stays counted: Resend may have it
- **Invites** have no retry: `email_per_business` and `email_total` join the two checks they already
  take in the invite's transaction (4 is the most `take` allows), so a refused invite counts nothing
- A database error: nothing is sent, the outbox or queue tries again
- The counters are `unlogged` (B178): a database crash starts the day's count again. Accepted

## Over the cap

| Email                    | What happens                                                                         |
| ------------------------ | ------------------------------------------------------------------------------------ |
| Receipt, invoice         | **Waits**, goes out just after the next UTC midnight; again if that day is full too  |
| Review request, feedback | Waits the same way. A review request older than 24 hours is then skipped, as today   |
| On the way               | **Skipped**: useless tomorrow. Logged with reason `daily_cap`                        |
| Invite                   | **Refused**: 429 `rate_limited` with `Retry-After`; nothing saved, the old link lives |

- **Waiting is not failing.** Listeners throw `TryLater(at)` (new, `platform/try-later.ts`); the outbox
  and queue workers catch it, keep the row waiting until `at` and give the try back. So an email that
  waits is never parked, reported as an error, or marked `emailFailedAt` (B451)
- `at` is one minute past midnight. What the email says is read again then, so an unsubscribe,
  an erased customer or a replaced invoice in between is respected
- Two small functions: `platform.event_later(id uuid, at timestamptz)` and `platform.queue_later(id uuid,
at timestamptz)`. Only a `waiting` row moves; the try count drops by one, never under 0; `at` more
  than 25 hours ahead is refused (22023). `security definer`, `search_path = ''`, `jovi_api` only
- During a deploy the old version sends uncounted, as today

## What the owner sees

- **Receipt**: `receiptSentAt` stays null ("not sent" on the past job) until it really went out
- **Invoice**: sent as today. Nothing says that the email waits: that is the notice below
- **Invite**: the 429, at once. Text and WhatsApp still work, as they use no email of ours
- **Notice "Some emails go out later"**: not here. A new category needs its words in `apps/web`, which
  PR 803 is changing. New backlog row (below); until then our alert is what tells

## Alerts (log and Sentry, as `email_code_daily_cap_reached`)

- `email_daily_cap_near`: the 24th counted email of the day (80% of 30), once a day
- `email_daily_cap_reached`: the first email of the day the total held back, once a day
- `email_business_cap_reached`: the same for a business, once a day per business, with its id

"Once" and "near" are counters too (`email_near`, `email_near_told`, `email_full_told`,
`email_business_told`), taken after the count, for an invite after its transaction. They hold ids,
kind and numbers, never an address or a name. A failing alert never stops an email.

## Contract

No new route, field or code. Only the `rate_limited` text of `createInvite` and `resendInvite`, already
written here with `openapi.yaml`.

## Touches

`apps/api/src/platform`, `apps/api/src/modules/messaging`, `modules/identity`, `modules/support`,
`packages/shared/src/contract/identity.ts`, `supabase/migrations` (from `20261223228000`),
`supabase/tests`. Tables: none changed, new functions on `platform.outbox` and `platform.queue`.
`modules/documents` does not change: its handler already passes on an error it doesn't know.

## Questions for Edan

1. **Money**: Free fits about 10 jobs a day over all businesses. Pro ($20 a month) before the pilot, or
   when the first `near` alert comes? With Pro the numbers here go up in one line
2. **Setup**: Resend describes the quota per account, so if dev and prod share one, they share the 100
   and our counts don't see each other. A separate account for prod, or Pro?
3. **Product**: is skipping "on the way" on a full day right? Built: yes, receipts and invoices go first

## New backlog rows (for the bookkeeping PR)

- Notice to the owner when emails wait or were skipped: category, words on web and phone, once a day per
  business (after PR 803)
- Treat Resend's own `daily_quota_exceeded` and `monthly_quota_exceeded` as "try later". Today they are a
  normal failure: a receipt gives up after 10 tries, with an error report
