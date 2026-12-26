# Shape: review request email after close (B127)

## Scope

Backlog B127. Product spec F6 ("review request with a direct Google link 2-24 h later"; "Review
link is built from the business's Google Place ID"; email only when the customer gave one, with
unsubscribe link and business address), ADR 0020 points 1 and 4 (no email: no send; "an
unsubscribed address gets no more review requests"), ADR 0018 (timer jobs are pg_cron jobs that
call one database function, safe to repeat, outside calls go through the outbox). Builds on B22
and B93 (pg_cron sweep writes outbox rows, the API delivers), B125 (`composeCustomerEmail`, kind
`review_request` already skips suppressed addresses), B126 (`JobDone` trigger pattern,
`jobs.receipt_job` door, listener errors and logs) and B128.

Between 2 and 24 hours after a job is closed done, the customer gets one email in the business's
name asking for a Google review, with the direct "write a review" link of the business's Google
Place ID. No email on the customer, an unsubscribed address, no Place ID or no postal address:
nothing is sent. Canceled jobs get nothing. Each job gets at most one request.

## Flow

```
close done -> jobs.job_events (to_status done) -> new trigger jobs.plan_review_request
  -> door messaging.plan_review_request(business, job, closed_at): one messaging.review_requests
  row (queued_at null)

pg_cron 'queue-review-requests' (every 10 minutes, minutes 5,15,...) -> messaging.sweep_review_requests()
  -> rows with queued_at null and closed_at between now() - 24 h and now() - 2 h, oldest first,
  at most 200, `for update skip locked` -> set queued_at, one outbox ReviewRequestDue {jobId}
  -> API outbox timer delivers -> messaging listener sendReviewRequest
  -> asSystem messaging.review_request_email(business, job) -> composeCustomerEmail kind
  review_request -> email port send (outside any transaction)
```

`apps/api/src/modules/jobs` and `identity` stay untouched (open PRs): the trigger lives in the
jobs schema through a new migration, like B126's `queue_receipt`. All wiring is inside
`apps/api/src/modules/messaging/index.ts` (`subscribeMessaging`).

## Contract

No route changes: no new JSON route, no page, no `openapi.yaml` change.

## Database (`supabase/migrations/20261219101000_review_request_email.sql`)

pgTAP: `supabase/tests/review_request_email.sql`; fixture rows in `business_isolation.sql`.

- Column `identity.businesses.google_place_id text`, null by default, check
  `^[A-Za-z0-9_-]{1,255}$` (Google Place IDs are URL safe); `audit.columns` row, not personal
- Table `messaging.review_requests (business_id, job_id, closed_at, queued_at, created_at)`,
  primary key `(business_id, job_id)`, foreign keys to `identity.businesses` and `jobs.jobs`
  with an index per foreign key, partial index on `closed_at` where `queued_at is null`. RLS on,
  no grant to `authenticated` or `anon` (only the cron owner and definer functions use it), audit
  trigger and `audit.columns` rows
- Trigger `jobs.plan_review_request` on `jobs.job_events` after insert when `to_status = 'done'`:
  calls the door `messaging.plan_review_request(business, job, closed_at)` (definer, granted to
  no one; `on conflict do nothing`). Done is final, so one row per job
- `messaging.sweep_review_requests() returns integer` (how many queued), run by the cron owner,
  not definer, revoked from every app role. Inserts outbox rows directly (as
  `messaging.queue_pushes`): `ReviewRequestDue` `{jobId}`. Safe to repeat: `queued_at` is set in
  the same statement, so a row is queued once
- Door of identity `identity.business_place_id(business)` (granted to no one): the Place ID of a
  live business, or null
- `messaging.review_request_email(business, job) returns jsonb`, definer, `jovi_api` only:
  `{outcome: "send", to, name, address, suppressed, placeId}` or `{outcome: "skipped", reason:
  "not_found" | "no_email" | "no_place_id" | "too_late"}`. not_found: business or job gone, of
  another business, not done (reuses `jobs.receipt_job`). too_late: now is more than 24 hours
  after `closed_at`, or `closed_at` is missing (fails closed: an outbox delivered late never
  sends outside the window). Reads other modules only through doors
- `cron.schedule('queue-review-requests', '5-55/10 * * * *', 'select messaging.sweep_review_requests()')`

## Email (`application/review-request.ts`)

- Event `ReviewRequestDue`, payload `{jobId}`, type next to its listener, subscribed in
  `subscribeMessaging`; repo `adapters/db/review-request.repo.ts`
- Review link: `https://search.google.com/local/writereview?placeid=<encoded Place ID>`
  (Google's direct "write a review" link), built in one function
- Subject `"How did <Business> do?"`; text `"Thanks again for choosing <Business>."`, then
  `"If you have a minute, a Google review helps us a lot."`, then `"Leave a review: <link>"`,
  then the B125 footer; html the same, escaped, the link as `<a>`
- `kind: "review_request"`: an unsubscribed address is skipped (`suppressed`), no postal address
  is skipped (`no_address`), both by `composeCustomerEmail`
- `idempotencyKey` `review-request-<jobId>-<address digest>` (digest since B722); stable unsubscribe link, so a retry sends the same body
- Errors and logs as B126: `unavailable` or a database error throws (outbox retries); `rejected`,
  `not_allowed` logged and reported, not retried; logs carry jobId and the reason, never the
  address, a name, the Place ID, the subject or the text

## Decisions (autopilot, small and reversible)

- The Place ID is a column on `identity.businesses` (business details live there); the unused
  `review_link` column stays as is. How the owner sets it is out of scope (product question), so
  for the pilot it is set by hand in the database
- Send at the first sweep at least 2 hours after the close (the earliest the spec allows); never
  after 24 hours
- A trigger on the done event plans the request (indexed table), instead of the sweep scanning
  `jobs.jobs` by `closed_at` (no index for that). Jobs closed before this migration get no request
- pg_cron now, as the row and ADR 0018 say; B201 later moves scheduled sends onto the work queue
- Email words are autopilot's, short and plain; they can change with no data change

## Out of scope

- See `acceptance.md`
