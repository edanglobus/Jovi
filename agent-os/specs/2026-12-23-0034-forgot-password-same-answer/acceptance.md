# Acceptance: Forgot password hides a failed send (B468)

Each line becomes one test with the same words.

## Same answer

- [x] Given the email vendor fails, when a reset is asked for a known and an unknown name, then both get the same 202 with the same body
- [x] Given the email vendor fails on a reset, when the logs and alerts are read, then there is one `email_code_send_failed` error line and one alert, and neither holds the name, address or code
- [x] Given a reset email failed, when the same name asks again within 30 s, then the answer is 429 `resend_too_soon`, the same as for an unknown name

## Same time

- [x] Given a vendor that answers fast, fails fast or never answers, when a reset is asked for a known and an unknown name, then both answer after the same fixed 2 s
- [x] Given a reset email still sending after 2 s, when the API answers, then it is the same 202 and the failure is logged and alerted once
- [x] Given a reset email that fails after the API answered, when the error comes, then it is caught and nothing more is logged or alerted

## Not changed

- [x] Given the email vendor fails, when a sign up code is asked for a free and a taken address, then both get the same 503 `email_unavailable`

Already tested, must stay green: a normal reset sends the code and answers 202 (B132), and a failed
delete account code answers 503 (B391).

## Permissions

- Public route: no caller and no business. The limits (B132, B411) guard it

## Out of scope

- Email change: the same leak, behind a login and the current password (see `shape.md`)
- Sending from a queue, retries, a new alert channel, screens and words
