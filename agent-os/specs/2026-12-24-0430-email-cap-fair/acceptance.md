# Acceptance: a fair email cap for several businesses (B526)

Each line becomes one test with the same words. "Counted" and "papers" (receipt, invoice, estimate) as in B467.
"Day": the UTC calendar day. Rules and numbers: `shape.md`.

## A cap per owner (`platform/email-cap.test.ts`, `email-cap.db.test.ts`, `invites.routes.db.test.ts`)

- [ ] Given an owner of two businesses with 30 counted emails today over both, when either sends a receipt, then it is held back
- [ ] Given an owner of two businesses with 20 counted emails today over both, when either sends a review request, then it is held back, and a receipt still goes out
- [ ] Given an owner at their cap, when another owner's business sends a receipt, then it goes out
- [ ] Given an owner of two businesses at 20 today, when they make an email invite in either, then it answers 429 with `Retry-After` until UTC midnight, and no invite is saved
- [ ] Given an owner at their cap, when emails of both businesses are held back, then `email_business_cap_reached` is reported once that day, with the business that met it first and no owner id
- [ ] Given no database, when a business sends, then it is its own owner and has a count of its own

## Who the owner is (pgTAP `supabase/tests/email_cap_fair.sql`)

- [ ] Given a business with one owner and a tech who joined earlier, when its owner for the cap is read, then it is the owner
- [ ] Given a business with two owners, when its owner for the cap is read, then it is the one who has been in it longest
- [ ] Given a first owner who is disabled or removed, when the owner is read, then it is the next one
- [ ] Given a business with no active owner, or an unknown id, when the owner is read, then it is the business id

## Fair order (pgTAP `email_cap_fair.sql`)

- [ ] Given three events of business A and one of B, when they are moved to the same later time, then A's wait until that time, 20 and 40 seconds after it, and B's until that time
- [ ] Given three queue items of A and one of B, when they are moved to the same later time, then they take turns the same way
- [ ] Given a row that is moved to the same time twice, when its time is read, then it did not count itself
- [ ] Given rows of a business that are delivered, or due before that time, when another is moved, then they take no place
- [ ] Given over 100 rows of a business that wait for the same time, when one more is moved, then it waits 100 places (33 minutes 20 seconds) and not longer
- [ ] Given 30 held receipts of A, written before 2 of B, when the next day starts, then B's 2 go out before A's fourth (`email-cap.db.test.ts`)
- [ ] Given those held receipts and an API that wakes up hours late, when it delivers once, then A and B still take turns (`email-cap.db.test.ts`)
- [ ] Given held events that are all overdue, when `platform.claim_events` runs, then it takes and answers them by the time they waited for, so B has its turn before A's second
- [ ] Given events that were never moved, when `platform.claim_events` runs, then they come in the order they were written

## The change notice (`email-cap.test.ts`, `password-logins.routes.test.ts`)

- [ ] Given the numbers, when the code cap and the most that the total can count are added, then they are at most Resend's 100 a day
- [ ] Given an email change, when the notice goes to the old address, then the day's total has one more and no owner's count changes
- [ ] Given 40 counted emails today, when a notice is sent, then it goes out and counts, and a receipt is still held back
- [ ] Given 50 counted today, when a notice is sent, then it goes out too, and `email_daily_cap_reached` is reported once
- [ ] Given a count that fails, when an email is changed, then the notice still goes out and the change answers as today

## Resend's quota (`integrations/email/email.test.ts`, `email-cap.test.ts`, messaging tests)

- [ ] Given Resend answers 429 `daily_quota_exceeded` or `monthly_quota_exceeded`, when a message is sent, then the reason is `quota` and the error does not hold the answer's text
- [ ] Given Resend answers 429 `rate_limit_exceeded`, another name, or an answer that is not JSON, when a message is sent, then the reason is `unavailable`
- [ ] Given Resend's quota is used up, when a receipt, invoice, estimate, review request or feedback email is sent, then it waits until one minute past UTC midnight, no try is spent and nothing is marked failed
- [ ] Given that waiting receipt, when the quota has room the next day, then it goes out once with the same key
- [ ] Given Resend's quota is used up, when a tech goes on the way, then no email is sent then or later, the log says `daily_cap` and the event is done
- [ ] Given Resend's quota is used up, when a login code is asked for, then it answers as for a provider that is down, and the log line's reason is `quota`
- [ ] Given any other failure of the provider, when a wrapped email is sent, then the same error comes out

## Alerts (`email-cap.test.ts`, `email-cap.db.test.ts`, `scripts/email-alert.test.mjs`)

- [ ] Given a review request already held back today, when the first receipt is held back, then `email_receipts_cap_reached` is reported once that day, also with two instances and for the invoice after it
- [ ] Given only an on the way, review request, invite or feedback email held back, when the alerts are read, then `email_receipts_cap_reached` is not there
- [ ] Given Resend's quota answers for several emails, when the alerts are read, then `email_provider_quota_reached` is reported once that day
- [ ] Given an alert that fails, when an email is held back, then it waits as usual
- [ ] Given the new alerts, when they are read, then they have no address, name, owner id or text
- [ ] Given the alert list in `alerts.tf`, when it is read, then it has both new names

## Permissions (pgTAP)

- [ ] Given `platform.email_cap_owner`, when anon, authenticated or service_role run it, then it is refused with 42501; `jovi_api` may
- [ ] Given `platform.event_later` and `platform.queue_later` after this migration, when anon, authenticated or service_role run them, then they are still refused with 42501
- [ ] Given a tech, or an owner of another business, when they ask for an email invite for an owner at their cap, then they are refused as today and count nothing

## Out of scope

- Anything the owner sees when an email waits (B525)
- Other numbers, a higher plan at Resend, and a separate account for prod (#806)
- Papers before review requests among held emails: the last 10 of a day are for papers already
- One person with several accounts: sign up limits, not this cap
- A monthly cap of our own
