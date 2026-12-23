# Acceptance: Email change hides a failed send (B510)

Each line becomes one test with the same words. "Free" and "taken" are the new address: nobody's,
or another person's login email.

## Same answer

- [ ] Given the email vendor fails, when an email change is asked for a free and a taken address, then both get the same 202 with the same body
- [ ] Given the email vendor fails on an email change, when the logs and alerts are read, then there is one `email_code_send_failed` error line and one alert, and neither holds the address or code
- [ ] Given an email change code failed to send, when the same address is asked for again within 30 s, then the answer is 429 `resend_too_soon`, the same as for a taken address
- [ ] Given an email change code failed to send, when a new one is asked for after 30 s and the vendor works, then the new code arrives and changes the email

## Same time

- [ ] Given a vendor that answers fast, fails fast or never answers, when an email change is asked for a free and a taken address, then both answer after the same fixed 2 s
- [ ] Given an email change code still sending after 2 s, when the API answers, then it is the same 202 and the failure is logged and alerted once
- [ ] Given an email change code that fails after the API answered, when the error comes, then it is caught and nothing more is logged or alerted

Already tested, must stay green: the taken address gets no email (B37), the reset lines (B468), and
a failed sign up or delete account code answers 503 (B132, B391).

## Permissions

- [ ] Given a wrong current password and a failing vendor, when an email change is asked for a free and a taken address, then both get the same 422 `login_failed`, nothing is sent and nobody waits the 2 s

The caller's own login only, not tied to a business.

## Out of scope

- Screens and words: the code step already has "Send a new code" (see `shape.md`)
- The notice to the old address after a change, sending from a queue, retries
- Making the alert reach someone (B509)
