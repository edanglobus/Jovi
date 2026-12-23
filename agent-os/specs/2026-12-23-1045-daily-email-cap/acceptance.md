# Acceptance: daily cap on customer and invite emails (B467)

Each line becomes one test with the same words. "Counted": receipt, invoice, on the way, review
request, invite, feedback. "Day": the UTC calendar day. Rules and numbers: `shape.md`.

## The numbers and the count (`platform/email-cap.test.ts`, `email-cap.db.test.ts`)

- [x] Given the numbers, when the code cap, the spare and the counted cap are added, then they are at most Resend's 100 a day
- [x] Given 30 counted emails today over all businesses, when an on the way, review request, invite or feedback email comes, then it is held back, and a receipt or an invoice still goes out
- [x] Given 40 counted emails today over all businesses, when a receipt comes, then it is held back
- [x] Given 20 counted emails of one business today, when its review request comes, then it is held back; its receipts go out up to 30
- [x] Given a business at its cap, when another business sends, then its email goes out
- [x] Given a held back email, when the counters are read, then it counted nothing on any of them
- [x] Given a full day, when the clock passes UTC midnight, then the next email goes out, also when the first one of yesterday was minutes before
- [x] Given an email counted today, when it is tried again today, then it counts nothing and is sent, also when the cap is full by now
- [x] Given an email counted yesterday that did not go out, when it is tried today, then it counts once today
- [x] Given two API instances and one email left, when 5 emails are sent at once, then exactly one goes out
- [x] Given counted emails, when the counter table is read, then it holds no address, business id or email key

## Codes are never blocked

- [x] Given a full total and a full business, when a sign up, reset, email change or delete code is asked for, then it is sent
- [x] Given codes sent today, when the counted emails are read, then the codes are not in them

## Over the cap (messaging, support, `invoice-files.db.test.ts`)

- [x] Given a full day, when a job is closed, then no receipt is sent, `receiptSentAt` is null and the event waits until one minute past UTC midnight
- [x] Given that waiting receipt, when the time comes, then it goes out once and `receiptSentAt` is set
- [x] Given that waiting receipt, when the next day is full too, then it waits one more day
- [x] Given a waiting receipt, when the customer is erased before midnight, then nothing is sent
- [x] Given a full day, when an invoice is sent, then the send answers as today, the email goes out after midnight with the same key, and `emailFailedAt` stays null
- [x] Given a full day, when a review request is due, then it waits, and it is skipped if the close is then over 24 hours ago
- [x] Given a full day, when a tech goes on the way, then no email is sent then or later, the log says `daily_cap` and the event is done
- [x] Given a full day, when feedback is sent, then it is saved and its email waits
- [x] Given a provider that is down, when a counted email is tried, then it fails and is tried again as today

## Invites

- [x] Given a full total or business for invites, when an email invite is made, then it answers 429 with `Retry-After` until UTC midnight, and no invite is saved
- [x] Given a full day, when a waiting invite is resent by email, then it answers 429 and the old link still works
- [x] Given a full day, when an invite is made by text or WhatsApp, or resent with no channel, then it works
- [x] Given an email invite that is refused as `already_member`, when the counters are read, then it counted nothing

## Waiting is not failing (pgTAP `supabase/tests/try_later.sql`, `outbox.test.ts`, `queue.test.ts`)

- [x] Given a claimed event or queue item, when it is moved to later, then it is `waiting` until that time and its try is given back
- [x] Given an item that waited 5 days in a row, when it runs, then it is not parked
- [x] Given a row that is delivered, done, parked or failed, when it is moved to later, then it does not change
- [x] Given a time more than 25 hours ahead, when a row is moved to it, then it is refused with 22023
- [x] Given a handler that throws `TryLater`, when the worker runs it, then the row waits and no error is logged as a failure or reported

## Alerts

- [x] Given 23 counted emails today, when the 24th and 25th are counted, then `email_daily_cap_near` is reported once
- [x] Given a full total, when several emails are held back, then `email_daily_cap_reached` is reported once that day, also with two instances
- [x] Given a full business, when several of its emails are held back, then `email_business_cap_reached` is reported once that day with its id
- [x] Given an invite that filled or met the cap, when it is answered, then the alerts are the same
- [x] Given an alert or a log line of the cap, when it is read, then it has no address, name or text
- [x] Given the alert's own count fails, when an email was counted, then the email still goes out

## Permissions (pgTAP)

- [x] Given `platform.event_later` and `platform.queue_later`, when anon, authenticated or service_role run them, then they are refused with 42501; `jovi_api` may
- [x] Given a tech, or an owner of another business, when they ask for an email invite on a full day, then they are refused as today and count nothing

## Out of scope

- A notice in the app, and Resend's own quota error (new rows in `shape.md`)
- A cap per business that an owner can see or change, and a monthly cap
- A cap on estimate emails (B517): when they exist they count here as invoices do
