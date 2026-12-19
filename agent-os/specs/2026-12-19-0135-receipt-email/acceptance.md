# Acceptance: receipt email and receipt page on close (B126)

Each line becomes one test with the same words. Tests are written before code.
Sources: backlog B126; product spec F6 ("receipt with details and thanks", "Receipt is a web page
with a unique link", email only when the customer gave one, unsubscribe link, business address);
ADR 0020 points 1, 4 and 5; approved design `customer-receipt-page-paid.png` and the
`new-customer-pages-sms-mobile-web` README (paid in cash, 7-day links, expired page shows no
address or tech and a way to reach the business); B124 (tech sees no customer email at close);
B125 (footer, suppression); B128 (outbox trigger, stable links, key per event); standards
`api/events.md`, `security/input-and-data.md`.

## Event

- [ ] Given an arrived job, when it is closed done, then one JobDone outbox row is written with the job's business and payload {jobId, eventId} of the done job event, and nothing else
- [ ] Given a job, when it is closed as customer canceled, then no JobDone row is written
- [ ] Given a close that fails (illegal, not_found or parts not confirmed), when it returns, then no JobDone row is written
- [ ] Given a done close with customerEmail, when JobDone is delivered, then the email saved by that close is the one used

## Email

- [ ] Given a customer with an email and a done job "Lockout" of $370.00 in business "Lock Pros", when JobDone is delivered, then one email goes to that address with subject "Your receipt from Lock Pros", senderName "Lock Pros", and text starting "Thanks for choosing Lock Pros."
- [ ] Given that email, when its text is read, then it has the job type, the close date in the business's time zone, "$370.00 paid" and the receipt link, and ends with the B125 footer (business name, address, why line, unsubscribe link)
- [ ] Given that email, when its html is read, then it has the same lines, the receipt link as a link, and the B125 footer; a business or job type name with < > & " is escaped
- [ ] Given a customer with no email, when JobDone is delivered, then nothing is sent and the event is done
- [ ] Given an address on the business's unsubscribe list, when JobDone is delivered, then the receipt is still sent
- [ ] Given a business with no postal address, when JobDone is delivered, then nothing is sent (skipped, no_address)
- [ ] Given a deleted job or a removed business, when JobDone is delivered, then nothing is sent
- [ ] Given the same JobDone delivered twice, when both sends go out, then both carry idempotencyKey "receipt-<eventId>" and the same text and html
- [ ] Given the same business and job, when two receipt tokens are made, then they are the same; another job or business gives another token, and each reads back
- [ ] Given the email provider answers unavailable, when the listener runs, then it throws so the outbox retries
- [ ] Given the database fails while reading the facts, when the listener runs, then it throws so the outbox retries
- [ ] Given the email provider answers rejected or not_allowed, when the listener runs, then it does not throw, and the error is logged and reported
- [ ] Given any send or skip, when the log lines are read, then they have jobId, eventId and the reason, and never the address, a name, the subject, the text or the token
- [ ] Given a done close, when the email port is down, then the close still answers 200 with the same answer (the email never blocks the close)

## Receipt page

- [ ] Given a receipt token of a done job paid in cash, when GET /r/{token} is opened, then it answers 200 HTML with the business initials, name and phone, "Paid" and the close time in the business's time zone, "Receipt R-<job number>", the job type and amount, "Total paid", "Paid in cash" and "Powered by Jovi"
- [ ] Given a customer "Maria Garcia" and a tech "Dani Rosen", when the page is shown, then it says "Maria G." with the job address and "Technician: Dani R."
- [ ] Given a customer with no name (or erased) or a tech with no name, when the page is shown, then that name is left out and the rest shows
- [ ] Given payment methods card, check, zelle and venmo, when the page is shown, then it says "Paid by card", "Paid by check", "Paid by Zelle" and "Paid by Venmo", and never card digits
- [ ] Given a done job with parts, when the page is shown, then no part name or part cost shows, and no tech share, business share, percent, customer phone or customer email
- [ ] Given an owner corrected the amount after the close, when the page is shown, then it shows the new amount
- [ ] Given names or an address with < > & ", when the page is shown, then they are escaped
- [ ] Given a close more than 7 days ago, when the page is opened, then it answers 410 with "This link has expired" and only the business name and phone (no address, no tech, no amount)
- [ ] Given a done job with no close time, when messaging.receipt_page is called, then it answers expired (fails closed; expiry lives in that function only)
- [ ] Given RATE_LIMIT_IP_PER_MINUTE opens of /r/{token} or /email/* from one address, when one more comes, then 429 rate_limited; from another address it is not capped
- [ ] Given a token we did not make, a changed token, an unsubscribe token, or a malformed one, when the page is opened, then it answers 404 "This link does not work"
- [ ] Given a token of a canceled, deleted or not yet done job, or of a removed business, when the page is opened, then it answers 404 "This link does not work"
- [ ] Given the database is down, when the page is opened, then it answers 503 "Try again in a minute"
- [ ] Given any answer of the page, when its headers are read, then they have Cache-Control no-store, X-Robots-Tag noindex, Referrer-Policy no-referrer and a Content-Security-Policy with default-src 'none' and no script
- [ ] Given a POST to /r/{token}, when it is sent, then nothing changes (the page has no POST)
- [ ] Given the page is opened, when the access log is read, then it has the route pattern, never the token

## Permissions

- [ ] Given a JobDone of business A naming a job of business B, when it is delivered, then nothing is sent (not_found)
- [ ] Given an event id of another job, when messaging.receipt_email is called, then it answers not_found
- [ ] Given a receipt token sealed for business A and a job of business B, when the page is opened, then it answers 404
- [ ] Given the page is opened with no sign-in, when it answers, then it shows only this job's receipt (no login, read only)
- [ ] Given a tech closes their job done with customerEmail, when the close answers, then the answer has no customer email and no receipt link (contact stays hidden at close)
- [ ] Given the tech or the owner closed the job, when JobDone is delivered, then the same email goes (the business sends it, not the person)
- [ ] Given roles authenticated, anon and service_role, when they call messaging.receipt_email, messaging.receipt_page or the door functions, then they are refused; only jovi_api may call the two messaging functions

## Out of scope

- "Download PDF" and the PDF copy (design and README): a follow-up row
- "Licensed & insured" and the warranty line: no saved data; needs a product decision (Edan)
- Priced lines (parts or services with a price each) and card brand or last digits (V2 payments)
- The "receipt sent" toast or any receipt line in the app; showing the receipt on the owner's
  phone (ADR 0020 consequences); a link in the close answer
- A shorter link domain (the design's `jovi.link/r/...`), the business logo (B148)
- SMS or WhatsApp receipt (V1, B30); a reply-to address (no business email field yet)
- Resending the receipt, a receipt for a canceled job, a receipt for a correction
- The review request email (B127)
