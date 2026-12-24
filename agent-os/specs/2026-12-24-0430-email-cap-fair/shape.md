# Shape: a fair email cap for several businesses (B526)

Backlog: B526, before more businesses than the pilot. Builds on B467 (`2026-12-23-1045-daily-email-cap`,
#804): 40 counted emails a UTC day over all businesses, 30 for one, the last 10 only for papers (receipt,
invoice, estimate). The rest of that spec stays. Five gaps are left, one part each below.

## 1. A cap per owner

Today one person with two businesses can use all 40.

- The counter `email_per_business` becomes `email_per_owner`: day + owner. Same numbers, 30 and 20. It
  **replaces** the business count, as an owner's count is never lower than one of their businesses'
  (and `RateLimits.take` allows 4 checks, which an invite already uses)
- **The owner** is the active member with the role `owner` who has been in the business longest. So one
  business has one count, and a new co-owner doesn't start a fresh one. No owner found: the business itself
- New `platform.email_cap_owner(business uuid) returns uuid`: `security definer`, `search_path = ''`,
  `jovi_api` only. It answers an id, which is only hashed into a key: never logged, never in an answer
- `createEmailCap` gets the lookup from `app.ts` (`ownerOf`). With no database (local, memory tests) a
  business is its own owner. For an invite it is read before the transaction, only when it sends an email
- The alert keeps its name, `email_business_cap_reached`, with the business that met the cap; once a day per owner
- A deploy, or a new first owner, starts that count again for the day. Accepted: the total still holds

## 2. Fair order for held emails

Today all held emails come due at the same minute and go oldest first, so one business with 30 waiting
uses most of the new day before another gets a turn.

- **Businesses take turns.** `platform.event_later` and `platform.queue_later` give each row its place:
  `at` + 20 seconds x the rows of the same business in that table that already wait for that time. So every
  business's first held email goes at 00:01, every second one 20 seconds later (the timers look every 10)
- "Already wait for that time": state `waiting` and due from `at` to under `at` + 34 minutes, the row itself not
  counted. At most 100 places, so the last goes 33 minutes and 20 seconds after `at`
- **Due rows are claimed by `next_try_at`, then `created_at`, then `id`** (`platform.claim_events`; it was
  `created_at`; `claim_queue` goes by `run_at` already). Prod scales to zero: after a late wake all places
  are overdue at once, and the turns must still hold. New index `outbox_due_order`; `outbox_due` is dropped
- An event that never waited has `next_try_at` = `created_at`, so normal events keep the order they were
  written in. A retried one now goes at the place of its retry time, no longer before all newer ones
- Within one business the order stays oldest first, as held rows are claimed in that order. The outbox
  and the queue each count their own rows
- Same signature, limits (25 hours on `at`) and grants. The running API version works with it

## 3. "Your email was changed" counts

Today it is not counted, so many of them on a full day could use up the codes' share.

- It takes one `email_total`, with a limit of 50 (40 + the spare 10): customer emails stop at 40 as today, and
  the notice still has the spare. Codes 50 + 50 is Resend's 100
- **It is always sent**: it warns a person whose account may be stolen. Past 50, or when the count fails, it goes
  out too. Past 50 the alert `email_daily_cap_reached` fires (once a day, as today)
- No owner count and no retry: `emailCap.countNotice()` in `confirmEmailChange`, just before the send
- Follow-up, backlog row B585: limit email changes per person a day, as notices past 50 still go out

## 4. Resend's own quota means "try later"

Resend's docs (`docs/api-reference/errors.md` and `account-quotas-and-limits.md`, read on 2026-12-24). All
three are 429, told apart by `name`:

| `name`                   | Means                                       | We do                                     |
| ------------------------ | ------------------------------------------- | ----------------------------------------- |
| `daily_quota_exceeded`   | 100 today; resets at midnight UTC           | wait for the next UTC day                 |
| `monthly_quota_exceeded` | the month is used up; a new cycle or a plan | the same, so it tries once a day          |
| `rate_limit_exceeded`    | too many calls in a second                  | as today: `unavailable`, retry in seconds |

Any other 429, or one we can't read, stays `unavailable`.

- The email port gets one more `EmailFailReason`: `quota`. Only `name` is read; the answer's text is never kept
- `emailCap.waitOnQuota(email)` wraps the port that messaging and support get in `app.ts`: `quota` becomes
  `TryLater` for one minute past the next UTC midnight. So receipt, invoice, estimate, review request and
  feedback wait without spending a try, and those senders don't change
- **On the way** is skipped with reason `daily_cap`, as when our own cap is full: tomorrow it is useless
- Login codes, invites and the change notice have no later. They answer as today; their log line says `quota`
- Alert `email_provider_quota_reached`, once a day, with the email's kind left out (the port doesn't know it)

## 5. An alert when papers wait

`email_daily_cap_reached` fires once a day, often for a review request at 30. A receipt held at 40 later that day
then tells nobody.

- New `email_receipts_cap_reached` (error): the first receipt, invoice or estimate of the day that our cap
  held back, by the total or by the owner. Once a day over all businesses, beside the alerts of today
- Facts: `kind`, `heldBy` (`total` or `owner`), `cap`. No id, address or name

Both new names go into `email_stopped_events` in `infra/terraform/bootstrap/alerts.tf` (B509). They email Edan only
after **the same bootstrap apply that B509 already waits for** (#837). Until then: the log line and Sentry's port.

## Contract

No new route, field or code. An owner of several businesses can get the invite 429 `rate_limited` earlier.

## Touches

`apps/api/src/platform`, `apps/api/src/integrations/email`, `apps/api/src/app.ts`,
`apps/api/src/modules/messaging` (`on-the-way.ts` only), `apps/api/src/modules/identity` (invites, email change),
`supabase/migrations` (from `20261224140000`), `supabase/tests`, `infra/terraform/bootstrap/alerts.tf`,
`infra/README.md`, `agent-os/standards/api/events.md`, `agent-os/product/reference/infrastructure.md`,
`supabase/AGENTS.md`. Tables: no column changed; `platform.outbox` gets another index; reads `identity.memberships`, moves rows of `platform.outbox` and
`platform.queue`. Not `invoice-email.ts` or `email-footer` (PR 877), not the contract or `openapi.yaml` (PR 879).

## Autopilot defaults (small, easy to change)

- All businesses of one owner share the 30 that one business has today
- With several owners, the longest-standing one counts
- 20 seconds between turns
- The change notice is never held back
