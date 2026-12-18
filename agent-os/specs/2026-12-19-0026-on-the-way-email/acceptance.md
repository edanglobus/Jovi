# Acceptance: "on the way" email to the customer (B128)

Each line becomes one test with the same words. Tests are written before code.
Sources: backlog B128, issue #334; product spec F3 and F6 ("Tech X from [business] is on the
way", email only when the customer gave one, unsubscribe link, business address); ADR 0020
points 1 and 4; v0-acceptance "Statuses move only in legal order"; B125 spec (footer,
suppression); standards `api/events.md` (outbox, idempotent listeners), `security/input-and-data.md`
(no personal data in logs).

## Event

- [ ] Given a job accepted, when it moves to on_the_way, then one JobMovedOnTheWay outbox row is written with the job's business and payload {jobId, eventId} of the new job event, and nothing else
- [ ] Given a job already on_the_way, when it is moved to on_the_way again, then no new outbox row is written
- [ ] Given a job on_the_way, when it moves to arrived, done or canceled, then no JobMovedOnTheWay row is written
- [ ] Given a move to on_the_way that fails (illegal or not_found), when it returns, then no outbox row is written

## Email

- [ ] Given a customer with an email and a tech named Dani in business "Lock Pros", when JobMovedOnTheWay is delivered, then one email goes to that address with subject "Dani from Lock Pros is on the way", senderName "Lock Pros", and text starting "Dani from Lock Pros is on the way."
- [ ] Given that email, when its text and html are read, then they end with the B125 footer (business name, address, why line, unsubscribe link) and unsubscribeUrl is set
- [ ] Given a tech with no saved name, when the email is made, then it says "Your technician from Lock Pros is on the way"
- [ ] Given a business or tech name with < > & ", when the html is made, then it is escaped
- [ ] Given a customer with no email, when JobMovedOnTheWay is delivered, then nothing is sent and the event is done
- [ ] Given an address on the business's unsubscribe list, when JobMovedOnTheWay is delivered, then nothing is sent (skipped, suppressed)
- [ ] Given a business with no postal address, when JobMovedOnTheWay is delivered, then nothing is sent (skipped, no_address)
- [ ] Given the job already moved to arrived, was canceled or was taken back before delivery, when JobMovedOnTheWay is delivered, then nothing is sent
- [ ] Given a deleted job or a removed business, when JobMovedOnTheWay is delivered, then nothing is sent
- [ ] Given the same JobMovedOnTheWay delivered twice, when both sends go out, then both carry idempotencyKey "on-the-way-<eventId>"
- [ ] Given the job moved on the way again later (a new event), when it is delivered, then a second email goes with the new event's key
- [ ] Given a job taken back and moved on the way again at the same instant (events with one time), when the older event is delivered, then nothing is sent and the newer event sends
- [ ] Given the same JobMovedOnTheWay delivered twice, when both sends go out, then they have the same text and html (the provider refuses a repeated key with another body)
- [ ] Given the same business and address, when two stable unsubscribe tokens are made, then they are the same; a different address or business gives a different token, and each reads back
- [ ] Given the email provider answers unavailable, when the listener runs, then it throws so the outbox retries
- [ ] Given the database fails while reading the facts, when the listener runs, then it throws so the outbox retries
- [ ] Given the email provider answers rejected or not_allowed, when the listener runs, then it does not throw, and the error is logged and reported
- [ ] Given any send or skip, when the log lines are read, then they have jobId, eventId and the reason, and never the address, a name, the subject or the text
- [ ] Given the move to on_the_way, when the email port is down, then the move still answers moved (the email never blocks the status)

## Permissions

- [ ] Given a JobMovedOnTheWay of business A naming a job of business B, when it is delivered, then nothing is sent (not_found)
- [ ] Given an event id of another job, when messaging.on_the_way_email is called, then it answers not_found
- [ ] Given the tech or the owner moved the job on the way, when the event is delivered, then the same email goes (the business sends it, not the person)
- [ ] Given roles authenticated, anon and service_role, when they call messaging.on_the_way_email or the door functions, then they are refused; only jovi_api may call messaging.on_the_way_email

## Out of scope

- ETA in the email ("ETA Y" in F6): no ETA source in V0 (no live tracking); needs a product decision
- SMS or WhatsApp "on the way" (V1, B30)
- A reply-to address (the business has no email field yet)
- A setting to turn the email off per business, and an "on the way" line in the app
- The receipt (B126) and review request (B127) emails
