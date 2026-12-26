# Acceptance: review request email after close (B127)

Each line becomes one test with the same words. Tests are written before code.
Sources: backlog B127; product spec F6 ("review request with a direct Google link 2-24 h later",
"Review link is built from the business's Google Place ID", email only when the customer gave
one, unsubscribe link, business address); ADR 0020 points 1 and 4; ADR 0018 (pg_cron, safe to
repeat, outside calls through the outbox); B22/B93 sweep pattern; B125 footer and suppression;
B126 listener errors and logs; standards `api/events.md`, `security/input-and-data.md`.

## Planning and sweep

- [ ] Given an arrived job, when it is closed done, then one messaging.review_requests row is written with the job's business, job and close time, not yet queued
- [ ] Given a job, when it is closed as customer canceled, then no review_requests row is written
- [ ] Given a done job closed 2 hours and 1 minute ago, when messaging.sweep_review_requests runs, then one ReviewRequestDue outbox row is written with the job's business and payload {jobId}, the row is marked queued, and it answers 1
- [ ] Given a done job closed 1 hour and 59 minutes ago, when the sweep runs, then no outbox row is written and the row stays not queued
- [ ] Given a done job closed more than 24 hours ago and never queued, when the sweep runs, then no outbox row is written
- [ ] Given a row already queued, when the sweep runs again, then no second outbox row is written (safe to repeat)
- [ ] Given more than 200 due rows, when the sweep runs once, then it queues the 200 oldest and the rest on the next run
- [ ] Given the migrations ran, when cron.job is read, then 'queue-review-requests' runs 'select messaging.sweep_review_requests()' every 10 minutes

## Email

- [ ] Given a customer with an email, a done job in business "Lock Pros" with Place ID "ChIJabc-123_x", when ReviewRequestDue is delivered, then one email goes to that address with subject "How did Lock Pros do?" and senderName "Lock Pros"
- [ ] Given that email, when its text is read, then it starts "Thanks again for choosing Lock Pros.", has the link "https://search.google.com/local/writereview?placeid=ChIJabc-123_x", and ends with the B125 footer (business name, address, why line, unsubscribe link)
- [ ] Given that email, when its html is read, then it has the same lines, the review link as a link, and the B125 footer; a business name with < > & " is escaped
- [ ] Given a customer with no email (or erased since the close), when ReviewRequestDue is delivered, then nothing is sent (skipped, no_email)
- [ ] Given an address on the business's unsubscribe list, when ReviewRequestDue is delivered, then nothing is sent (skipped, suppressed)
- [ ] Given a business with no Place ID, when ReviewRequestDue is delivered, then nothing is sent (skipped, no_place_id)
- [ ] Given a business with no postal address, when ReviewRequestDue is delivered, then nothing is sent (skipped, no_address)
- [ ] Given a deleted job or a removed business, when ReviewRequestDue is delivered, then nothing is sent (skipped, not_found)
- [ ] Given a job closed more than 24 hours ago (or with no close time), when messaging.review_request_email is called, then it answers skipped too_late
- [ ] Given a Place ID that is not URL safe, when it is saved on identity.businesses, then it is refused (check violation)
- [ ] Given the same ReviewRequestDue delivered twice, when both sends go out, then both carry idempotencyKey "review-request-<jobId>-<address digest>" and the same text and html
- [ ] Given the email provider answers unavailable, when the listener runs, then it throws so the outbox retries
- [ ] Given the database fails while reading the facts, when the listener runs, then it throws so the outbox retries
- [ ] Given the email provider answers rejected or not_allowed, when the listener runs, then it does not throw, and the error is logged and reported
- [ ] Given any send or skip, when the log lines are read, then they have jobId and the reason, and never the address, a name, the Place ID, the subject or the text

## Permissions

- [ ] Given a ReviewRequestDue of business A naming a job of business B, when it is delivered, then nothing is sent (not_found)
- [ ] Given the tech or the owner closed the job, when ReviewRequestDue is delivered, then the same email goes (the business sends it, not the person)
- [ ] Given roles authenticated and anon, when they read messaging.review_requests, then they get no rows of any business (RLS on, no grant)
- [ ] Given roles authenticated, anon, service_role and jovi_api, when they call messaging.sweep_review_requests, messaging.plan_review_request or identity.business_place_id, then they are refused
- [ ] Given roles authenticated, anon and service_role, when they call messaging.review_request_email, then they are refused; only jovi_api may call it

## Out of scope

- How the owner sets the Google Place ID (business details screen, Places search or paste): a
  product question for Edan (`needs-edan`); until then it is set by hand in the database
- The design's private rating page first (4-5 stars to Google, 1-3 a private note to the owner):
  open question in `design/mobile/new-customer-pages-sms-mobile-web/README.md`, needs Edan
- Quiet hours or a time-of-day rule for the send (it goes at the first sweep 2 hours after close)
- A second reminder, a resend, a request for jobs closed before this migration
- SMS or WhatsApp review request (V1, B30); moving the sweep onto the work queue (B201)
- Counting new Google reviews (product spec measures)
