# Shape: "on the way" email to the customer (B128)

## Scope

Backlog B128, issue #334 (optional in V0), product spec F3 ("On the way ... customer gets an email
with tech and business name if built, ADR 0020") and F6 ("Tech X from [business] is on the
way"), ADR 0020 points 1 and 4. Builds on B14 (status moves write `jobs.job_events`), B123
(email port) and B125 (footer, unsubscribe link, suppression list, `prepareCustomerEmail`).

When a job moves to On the way, the customer gets one email in the business's name:
"<Tech> from <Business> is on the way", only when the customer has an email and is not
unsubscribed from this business. No email means no send; the move itself never waits for or
fails on the email. No API route, no screen, no contract change.

## Flow (architecture.md: a new feature is a new listener)

```
jobs.move_status -> update jobs.jobs -> jobs.record_status_change inserts jobs.job_events
  -> new jobs trigger (to_status = 'on_the_way'): outbox row JobMovedOnTheWay, same transaction
  -> after commit: outbox deliverer -> messaging listener (apps/api/src/modules/messaging)
     -> asSystem: messaging.on_the_way_email(business, job, event) gathers the facts
     -> prepare (footer, unsubscribe link, suppression) -> email port send (outside the transaction)
```

- Event `JobMovedOnTheWay`, payload `{ jobId, eventId }` (ids only, events.md). Written by a
  trigger in the jobs schema on `jobs.job_events` after insert, so the jobs TS module and
  `jobs.move_status` stay untouched. A move to a status the job already has writes no event row,
  so it writes no outbox row either
- The type lives in messaging (`application/on-the-way.ts`), next to its only listener, until
  jobs gets a TS writer of it; subscribed in `subscribeMessaging`
- `messaging.on_the_way_email(business uuid, job uuid, event uuid) returns jsonb`: definer,
  granted to `jovi_api` only, run with `asSystem` (the outbox has no caller; a tech has no
  `customer.view`). Reads other modules only through door functions granted to no one (jobs:
  the job's live status, tech and customer for this business; customers: the email; identity:
  the tech's name and `business_for_email`), never their tables (architecture rule). Answers:
  - `{outcome: "send", to, techName, name, address, suppressed}` (techName may be null)
  - `{outcome: "skipped", reason}`: `not_found` (business or job gone, job of another business,
    or event not of this job), `not_on_the_way` (job moved on: arrived, done, canceled, taken
    back before delivery), `no_email` (customer has no email)
- `prepareCustomerEmail` gets kind `on_the_way`. The suppression rule becomes: every kind but
  `receipt` is skipped for an unsubscribed address (today only `review_request`; ADR 0020 point
  4 keeps only the receipt going). The footer is reused as is; the facts come from the function
  above, so the footer builder is split out of the caller-based context read (same output)
- Text (English, US pilot, one place in the module):
  - subject `"<Tech> from <Business> is on the way"`
  - text `"<Tech> from <Business> is on the way."` then the B125 footer; html the same, escaped
  - no tech name saved: `"Your technician from <Business> is on the way"`
- Send: `senderName` business name, `unsubscribeUrl`, `idempotencyKey` `on-the-way-<eventId>`
  (the same event twice sends once at the provider). No `replyTo` (no business email yet)
- Errors: `EmailSendFailed` `unavailable` or a database error throws, so the outbox retries
  (it stops at `not_on_the_way` once the tech arrives). `rejected` and `not_allowed` are logged
  and reported (no address, subject or text in the log), not retried
- Logs: skip reason, jobId, eventId; never the address, name or text
- Wiring: messaging gets the email port (`EmailSender`), `app.ts` passes
  `outsideTransaction("email", deps.email ?? createFakeEmailSender())`, `server.ts` passes
  `createEmailSender(config)`

## Database (`supabase/migrations/20261219091000_on_the_way_email.sql`)

- No new table. New column `jobs.job_events.seq` (identity, insert order; audit: not
  personal). Trigger on `jobs.job_events` (after insert, when to_status is `on_the_way`), function in the jobs schema, inserts the outbox row directly (definer, like the
  offer alert cron: `platform.add_event` checks membership, which a trigger need not repeat)
- Door functions granted to no one; `messaging.on_the_way_email` granted to `jovi_api`
- pgTAP: `supabase/tests/on_the_way_email.sql`

## Decisions (autopilot, small and reversible)

- Trigger on job events, not a change to `jobs.move_status`: every way into On the way is
  covered and the jobs function stays as is (open PR #412 works in jobs)
- Send only if the job is still On the way at delivery: no stale "on the way" after arrival
  or cancel
- An unsubscribed address gets no "on the way" (item text; ADR 0020 keeps only the receipt)
- A job moved On the way again later (new tech after a take back) is a new event: one more email
- The unsubscribe link uses a stable token (iv from an HMAC of the content, not random): a retry
  must send the same body, or the provider refuses the repeated idempotency key. The B125 random
  token stays for the other emails
- "Newer event" is by a new `jobs.job_events.seq` (insert order), not `occurred_at`: two events
  can share a time, and then the older one would still send

## Out of scope

- See `acceptance.md`
