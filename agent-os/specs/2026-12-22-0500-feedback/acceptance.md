# Acceptance: Help and feedback API (B327)

Source: backlog B327, roadmap V0 release basics (Edan 2026-12-22), design `design/v4/v0-release`
(help screens, B328). See `shape.md`. "Good feedback" below is `{ text: "The close button is hard
to find", screen: "me/help", appVersion: "1.4.0+52", device: "iPhone 15, iOS 18.2" }`. Tests use
the fake email sender and `SUPPORT_EMAIL=support@jovi.test` unless a line says otherwise.

## Send

- [ ] Given a tech of business A and good feedback, when they send it to A, then the answer is 201 with `feedback.id` and `feedback.createdAt`, and one `support.feedback` row of A holds the text, screen, app version, device and the tech as sender
- [ ] Given the owner of business A, when they send good feedback to A, then the answer is 201
- [ ] Given text with spaces around it and new lines inside, when it is sent, then the saved text is trimmed and keeps its new lines
- [ ] Given a text of 2000 characters, when it is sent, then the answer is 201; with 2001 characters, the answer is 400 `validation_failed` and no row is saved
- [ ] Given an empty or only-spaces text, screen, app version or device, when it is sent, then the answer is 400 `validation_failed` and no row is saved
- [ ] Given a screen over 100, a device over 120 or an app version over 40 characters, when it is sent, then the answer is 400 `validation_failed`
- [ ] Given a control character (not a new line or tab) in the text, or any control character in the screen or device, when it is sent, then the answer is 400 `validation_failed`
- [ ] Given an app version with a space or a slash, when it is sent, then the answer is 400 `validation_failed`
- [ ] Given no Idempotency-Key, when feedback is sent, then the answer is 400 `idempotency_key_required` and no row is saved
- [ ] Given feedback was sent with key K, when the same request is sent again with K, then the answer is the first 201 answer, there is one row, and one email is sent
- [ ] Given a C1 control character (U+0080 to U+009F) in the text, screen or device, when it is sent, then the answer is 400 `validation_failed`
- [ ] Given a person sent 5 feedbacks to A in the last hour, when they retry the 5th with its key, then the answer is the first 201 and the retry spends no count
- [ ] Given a person removed from A sends feedback many times, when the members of A then send 30, then all 30 are 201: a removed member spends no business count
- [ ] Given a person sent 5 feedbacks to A in the last hour, when they send a 6th, then the answer is 429 `rate_limited` with `Retry-After` and no row is saved
- [ ] Given business A got 30 feedbacks in the last day, when any member of A sends one more, then the answer is 429 `rate_limited` with `Retry-After`; a member of business B can still send to B
- [ ] Given the database is not reachable, when feedback is sent, then the answer is 503 and nothing is emailed

## Email to support

- [ ] Given feedback was saved, when the outbox delivers `FeedbackSent`, then one email goes to `SUPPORT_EMAIL` with subject `Jovi feedback: <business name>` and idempotency key `feedback-<id>`
- [ ] Given that email, when its body is read, then it has the business name and id, the sender's name and person id, screen, app version, device, sent time (UTC), feedback id and the text; it has no html part and no unsubscribe link
- [ ] Given feedback whose text holds `<b>hi</b>`, when the email is sent, then the text part holds it as typed and there is no html part
- [ ] Given the email provider is unavailable, when feedback is sent, then the answer is still 201 and the outbox retries the email later with the same idempotency key
- [ ] Given the provider rejects the email (`rejected` or `not_allowed`), when the listener runs, then the error is logged with the feedback id and reported, and it is not retried
- [ ] Given `SUPPORT_EMAIL` is not set and the provider is the fake, when feedback is sent, then the answer is 201, the row is saved, no email is sent, and the log says `support_email_not_set`
- [ ] Given a business name with CR, LF or other control characters, when the email is sent, then the subject is one line with each run of them as one space
- [ ] Given the sender was removed from the business after sending, when the email is sent, then it still goes, with no sender name
- [ ] Given any send or email, when the logs are read, then they hold ids and reasons only: no feedback text, screen, device, names or the support address

## Config

- [ ] Given `SUPPORT_EMAIL` is `support@jovi.test`, when the config loads, then it is read
- [ ] Given `SUPPORT_EMAIL` is `not-an-email` or `Jovi <support@jovi.test>`, when the config loads, then startup fails naming `SUPPORT_EMAIL` and not its value
- [ ] Given `EMAIL_PROVIDER=resend` with every other email value set and no `SUPPORT_EMAIL`, when the config loads, then startup fails naming `SUPPORT_EMAIL`
- [ ] Given `.env.example` and the config schema, when the drift test runs, then both list `SUPPORT_EMAIL`, and the Terraform stack env names `SUPPORT_EMAIL`
- [ ] Given a config, when the startup summary is logged, then it says whether a support email is set, never the address

## Permissions

- [ ] Given a member of business B only, when they send feedback to business A, then the answer is 404 `not_found` and no row is saved
- [ ] Given a person removed from business A after their token was issued, when they send feedback to A, then the answer is 404 `not_found` (the database checks membership live)
- [ ] Given no token, when feedback is sent, then the answer is 401
- [ ] Given the database (RLS), when a tech of A selects `support.feedback`, then they see only their own rows of A; the owner of A sees no one else's rows, and a member of B sees no rows of A
- [ ] Given the database, when any signed-in user or `jovi_api` tries to insert, update or delete `support.feedback` directly, then it is refused; only `support.send_feedback` writes it

## Erase

Default chosen while needs-edan #624 is open: the row stays, text and device become `Removed`.

- [ ] Given a person who sent feedback to A, when the owner erases them (B232), then their feedback rows of A keep sender, screen and app version, text and device become `Removed`, and other senders' rows do not change
- [ ] Given a person who sent feedback, when they delete their account (B323), then it answers deleted (the sender reference does not block it) and their feedback rows keep the sender with text and device `Removed`

## Out of scope

- Help screens, FAQ text, "Contact us" and the app sending its version and device: B328
- The person's login email as Reply-To on the support email: a new product choice about sharing
  their address (needs-edan). Until then support finds the person by ids
- The real `SUPPORT_EMAIL` address per environment: set with B129 when Resend goes live
  (needs-edan: which address)
- How long feedback rows are kept: needs-edan #624 (data kept, Terms and Privacy B325)
- Screenshots or files with feedback, a support inbox or reply flow in the app, a list or read
  route
