# Shape: receipt email and receipt page on close (B126)

## Scope

Backlog B126. Product spec F6 ("receipt with details and thanks"; "Receipt is a web page with a
unique link"; email only when the customer gave one, with unsubscribe link and business address),
ADR 0020 points 1, 4 and 5 (no email on the job: no send, the job still closes; a receipt still
goes to an unsubscribed address). Approved design
`design/mobile/new-customer-pages-sms-mobile-web/customer-receipt-page-paid.png` and its README
("Cash receipts say Paid in cash"; "Links expire 7 days after the job"; expired links "never show
the address or the tech. Always offers a way to reach the business"). Builds on B113 (business
name, phone, address, time zone), B123 (email port), B124 (email saved at close in the close's
transaction), B125 (footer, unsubscribe, `composeCustomerEmail`) and B128 (outbox trigger and
messaging listener pattern, stable link token, idempotency key per event).

When a job is closed done, the customer gets one email in the business's name that thanks them,
gives the job, total and date, and links the receipt page. The page is a tiny HTML page the API
renders: no login, read only, the link is a sealed token nobody can guess or change. No email on
the customer: no send, the close answers as before. Canceled closes send nothing.

## Flow (architecture.md: a new feature is a new listener)

```
POST /v1/jobs/{id}/close (done) -> jobs.close_job -> status done -> jobs.record_status_change
  inserts jobs.job_events (to_status done) -> new jobs trigger queue_receipt: outbox row JobDone
  (same transaction; the B124 email is saved in it too) -> close calls outbox.deliverDue (B218)
  -> messaging listener sendReceipt -> asSystem messaging.receipt_email(business, job, event)
  -> composeCustomerEmail kind receipt -> email port send (outside the transaction)

GET /r/{token} -> read token (business, job) -> asSystem messaging.receipt_page(business, job)
  -> HTML receipt, or "link expired" (name and phone only), or "link does not work"
```

`apps/api/src/modules/jobs` stays untouched (open PR #414): the trigger lives in the jobs schema
through a new migration, like B128's `queue_on_the_way`.

## Contract (written first)

Page route, not JSON, so not in `apiRoutes` or `openapi.yaml` (contract/page.ts, B125):

- `showReceipt`: `GET /r/{token}`, tag `messaging`, no login (the token is the proof),
  params `{ token: pageTokenSchema }`. In `packages/shared/src/contract/messaging.ts`, exported
  from `@jovi/shared`. `test-writer` adds it to `messagingPages` with the red tests
- Answers (HTML, headers as the unsubscribe page: `no-store`, `noindex`, `no-referrer`, strict
  CSP with no script):
  - 200 receipt: the done job, as below
  - 410 expired: more than 7 days after the close; business name and phone only
  - 404 "This link does not work": a token we did not make or that was changed, an unsubscribe
    token, a job that is not done, deleted, of another business, or a removed business
  - 503 "Try again in a minute": the database is down
- No new JSON route, no `closeJob` change (the close answer stays as is; no email, no link in it)

## Receipt page content (no more than the design shows)

- Business: initials badge, name, phone (from B113). "Licensed & insured" is not saved anywhere:
  left out
- "Paid · Dec 17, 3:04 PM": `closed_at` in the business's time zone
- "Receipt R-1042": the job number (B155)
- Customer "Maria G." (first word and the last word's initial; left out when no name or erased)
  and the job address as saved
- One line: the job type name and the amount; "Total paid" the amount (`Cents` via
  `formatMoney`). Parts are not shown: their saved cost is what the business paid, not a price
- Payment: "Paid in cash" (design README), "Paid by card", "Paid by check", "Paid by Zelle",
  "Paid by Venmo". No card digits (card payments are V2)
- "Technician: Dani R." (same name rule; left out when none). Warranty line: no data, left out
- "Powered by Jovi"; the link itself is not printed (the customer already has it)

## Token (`adapters/crypto/receipt-token.ts`)

Same sealed format as the B125/B128 unsubscribe token (`v1.` + base64url AES-256-GCM), content
`{k: "receipt", b: businessId, j: jobId}`, a key derived with its own label from
`EMAIL_LINK_SECRET`, iv from an HMAC of the content (stable: a retried email carries the same
link and body). No table: the page reads live rows, so an erased customer or a removed job is
gone from it at once. An unsubscribe token never reads as a receipt token and the other way round.

## Database (`supabase/migrations/20261219095000_receipt_email.sql`)

No new table. pgTAP: `supabase/tests/receipt_email.sql`.

- Trigger `jobs.queue_receipt` on `jobs.job_events` after insert when `to_status = 'done'`:
  inserts outbox `JobDone` `{jobId, eventId}` (definer, granted to no one, like B128)
- Door of jobs `jobs.receipt_job(business, job)`, granted to no one: `{number, title, address,
  amountCents, paymentMethod, closedAt, techId, customerId}` of a live done job, else null
- Door of customers `customers.name_of(business, customer)`, granted to no one (email reuses
  B128's `customers.email_of`)
- Door of identity `identity.business_for_receipt(business)`: `{name, phone, timeZone}` of a live
  business, granted to no one (B125's `business_for_email` has no phone or time zone)
- `messaging.receipt_email(business, job, event) returns jsonb`, definer, `jovi_api` only:
  `{outcome: "send", to, name, address, suppressed, number, title, amountCents, closedAt,
  timeZone}` or `{outcome: "skipped", reason: "not_found" | "no_email"}` (not_found: business or
  job gone, job of another business, not done, or event not this job's done event)
- `messaging.receipt_page(business, job) returns jsonb`, definer, `jovi_api` only:
  `{outcome: "found", business: {name, phone}, number, closedAt, timeZone, customerName,
  address, title, amountCents, paymentMethod, techName}`, `{outcome: "expired", business:
  {name, phone}}` when `now() > closed_at + 7 days`, or `{outcome: "not_found"}`
- Both read other modules only through door functions (architecture rule)

## Email (`application/receipt.ts`)

- Event `JobDone`, payload `{jobId, eventId}`, type in messaging next to its listener, subscribed
  in `subscribeMessaging`
- Subject `"Your receipt from <Business>"`; text `"Thanks for choosing <Business>."`, then
  `"<Job type> · Dec 17, 2026 · $370.00 paid"`, then `"Your receipt: <link>"`, then the B125
  footer; html the same, escaped, the link as `<a>`
- `kind: "receipt"`: an unsubscribed address still gets it (ADR 0020 point 4); no postal address
  skips (`no_address`, B125 fail closed)
- `idempotencyKey` `receipt-<eventId>`; stable unsubscribe and receipt links, so a retry sends the
  same body
- Errors and logs as B128: `unavailable` or a database error throws (outbox retries);
  `rejected`, `not_allowed` logged and reported, not retried; logs carry jobId, eventId and the
  reason, never the address, a name, the subject, the text or the token
- Wiring: `createMessagingModule` gets `sendReceipt` and `receiptPage`; `mountMessagingPages`
  mounts `GET /r/{token}`; `app.ts` passes them (no new config: `emailLinks` has the secret and
  `PUBLIC_API_URL`)

## Decisions (autopilot, small and reversible)

- Event from a jobs trigger on the done job event, not a change to `jobs.close_job` or the jobs
  module (open PR #414); the B124 email is saved in the same transaction, before delivery
- Sealed stateless token, no link table: nothing to keep in step with erase, and the B128 stable
  trick keeps retries identical. Changing `EMAIL_LINK_SECRET` breaks old links (as unsubscribe)
- Receipt number is the job number (`R-` + number); no separate receipt counter
- The page reads live data: an owner correction (B78) after the close shows the new amount; the
  email states what was saved when it went out
- One line (job type and amount) instead of the design's priced lines: priced lines need prices
  per line, which V0 does not save
- 7 days from `closed_at` (design README rule for customer links), then an expired page with
  only the business name and phone

## Out of scope

- See `acceptance.md`
