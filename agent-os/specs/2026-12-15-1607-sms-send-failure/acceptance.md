# Acceptance: SMS send failure answers a typed 503 (B151)

Source: B42 AI review finding on `sendSmsCode` (PR #127: "log it with a constant message and
answer a typed 503 instead of an untyped 500 ... or say in the spec that the lost send is
accepted"), B42 spec rules (nothing raw logged) and `standards/global/errors.md` (typed codes,
no vendor errors or personal data leak). Vitest. Each line is one test with the same words.

## Contract

- [ ] Given the contract, when `sendSmsCode` is read, then it lists 503 `sms_unavailable`

## Send fails

- [ ] Given an SMS provider that throws, when a code is asked for, then 503 `sms_unavailable`, not 500 `internal_error`
- [ ] Given an SMS provider that throws an error holding the phone, when a code is asked for, then one `error` log `sms_send_failed` and one error report go out, and no log line or report holds the phone, the code or the vendor message
- [ ] Given an SMS provider that throws, when a code is asked for, then the code stays stored and counted: a new ask within 30 s answers 429 `resend_too_soon` (the lost send is accepted)
- [ ] Given an SMS provider that throws once and then works, when a code is asked for again after 30 s, then 202 and the new code logs in

## Permissions

- [ ] Public route, no caller: no change. Given the send fails, when the answer is read, then it says nothing about whether the phone has an account (same 503 for both)

## Out of scope

- Retrying the send, a real provider (B31), giving the send back to the limits, app screens (B152)
