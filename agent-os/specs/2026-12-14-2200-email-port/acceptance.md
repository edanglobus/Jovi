# Acceptance: Email port and config (B123)

Each line becomes one test with the same words. Tests are written before code. No test ever
reaches the real Resend API: adapter tests pass a fake `fetch`.

## Config

- [ ] Given no EMAIL_ vars, when config loads, then EMAIL_PROVIDER is fake and createEmailSender gives the fake sender
- [ ] Given EMAIL_PROVIDER=postmark, when config loads, then it fails naming EMAIL_PROVIDER
- [ ] Given EMAIL_PROVIDER=resend and no EMAIL_API_KEY, when config loads, then it fails naming EMAIL_API_KEY
- [ ] Given EMAIL_PROVIDER=resend and no EMAIL_FROM, when config loads, then it fails naming EMAIL_FROM
- [ ] Given an EMAIL_FROM display name with CR or LF, when config loads, then it fails naming EMAIL_FROM
- [ ] Given an EMAIL_API_KEY that does not start with re_, when config loads, then it fails naming EMAIL_API_KEY and the message does not contain the value
- [ ] Given an EMAIL_FROM that is not "a@b.c" or "Name <a@b.c>", when config loads, then it fails naming EMAIL_FROM
- [ ] Given EMAIL_API_KEY= and EMAIL_FROM= empty as in .env.example, when config loads with the fake, then they are not set and it loads
- [ ] Given a valid resend config, when configSummary runs, then it shows email "resend" and no key or sender value
- [ ] Given .env.example and the Terraform stack, when names are compared with the API schema, then EMAIL_PROVIDER, EMAIL_API_KEY and EMAIL_FROM match (existing drift tests stay green)

## Fake

- [ ] Given the fake sender, when a message is sent, then it is kept in sent and the answer id is fake-1
- [ ] Given the fake sender, when the caller changes the message after sending, then the kept copy does not change
- [ ] Given the fake sender and a bad replyTo, when a message is sent, then it throws EmailSendFailed with reason rejected and keeps nothing

## Resend adapter (fake fetch)

- [ ] Given the Resend adapter, when a message is sent, then it POSTs https://api.resend.com/emails with "Bearer <key>" and JSON from, to as a one-item list, subject, text and html, and answers the returned id
- [ ] Given a senderName, when a message is sent, then from is the quoted name with the EMAIL_FROM address
- [ ] Given a senderName with a line break, quote or angle bracket, when a message is sent, then those characters are removed from the from name
- [ ] Given a senderName with a tab, a line separator U+2028 or a paragraph separator U+2029, when a message is sent, then it is removed from the from name
- [ ] Given a bare a@b.c EMAIL_FROM and a senderName, when a message is sent, then from is the quoted name with that address
- [ ] Given a replyTo that is not a plain email (CRLF, display name, list), when a message is sent, then it throws EmailSendFailed with reason rejected and nothing is sent
- [ ] Given an unsubscribeUrl that is not an https URL without whitespace or <>, when a message is sent, then it throws EmailSendFailed with reason rejected and nothing is sent
- [ ] Given a replyTo, when a message is sent, then the body has reply_to
- [ ] Given an unsubscribeUrl, when a message is sent, then the body headers have List-Unsubscribe "<url>" and List-Unsubscribe-Post "List-Unsubscribe=One-Click"
- [ ] Given an idempotencyKey, when a message is sent, then the request has the Idempotency-Key header
- [ ] Given Resend answers 422, when a message is sent, then it throws EmailSendFailed with reason rejected
- [ ] Given Resend answers 401, when a message is sent, then it throws EmailSendFailed with reason not_allowed
- [ ] Given Resend answers 429 or 500, when a message is sent, then it throws EmailSendFailed with reason unavailable
- [ ] Given fetch throws or times out, when a message is sent, then it throws EmailSendFailed with reason unavailable
- [ ] Given Resend answers 200 without an id, when a message is sent, then it throws EmailSendFailed with reason unavailable
- [ ] Given any failed send, when the error is read, then its message has no key, address, subject or answer body
- [ ] Given a valid resend config and an injected fetch, when createEmailSender is used, then the request goes through that fetch with the config key and sender

## Permissions

- No route and no business data: there is no caller to check. Permission lines come with the
  items that send (B124 to B128, B132)

## Out of scope

- Who sends what (B124 to B128, B132), templates, footer, unsubscribe link and suppression (B125)
- Resend account, domain, real key (B129); webhooks, retries, outbox
