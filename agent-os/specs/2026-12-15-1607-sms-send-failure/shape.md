# Shape: SMS send failure answers a typed 503 (B151)

## Scope

B42 AI review finding on `apps/api/src/modules/identity/application/sms-codes.ts`
(`sendSmsCode`): `sms.send` runs after the send transaction commits. If the SMS provider throws,
the code is already stored and counted against the phone, address and daily caps, and the caller
gets an untyped 500 `internal_error`. The error handler logs the vendor error as it is, which
may carry the raw phone (B42 rule: no phone, IP or code in logs).

This slice catches that one failure, logs a constant message and answers a typed 503.

## Route change (contract first, ADR 0012)

`POST /auth/sms-codes` (`sendSmsCode`) gains one error, no new route:

- 503 `sms_unavailable`: the text could not be sent. The code still counts against the limits;
  ask again after 30 seconds. Written in `packages/shared/src/contract/identity.ts`

## Rules

- `sendSmsCode` (application) catches only a throw from `deps.sms.send` and returns
  `err("sms_unavailable")` (a `Result`, `global/errors.md`: vendor errors map to our codes).
  Database errors before it keep their current answers (`database_busy` or the hidden 500)
- **Constant log**: one `error` log `sms_send_failed` with only `{ code: "sms_unavailable" }`;
  never the vendor message, the phone, the address or the code. One `ErrorReporter` event with a
  constant `Error("sms_send_failed")`, no cause (the vendor error may hold the phone). Logged
  once: the route throws an `AppError` with no cause and `reported: true`, so the error handler
  and the request log add no second error line or report
- **The lost send is accepted**: the stored code stays stored and counted (phone, address and
  daily caps, and the 30 s resend wait). Fail closed: a provider that timed out may still have
  sent the text, and undoing the count would let a broken provider be used to skip the caps.
  The person asks again after 30 seconds
- Route: `sms_unavailable` becomes `AppError({ kind: "unavailable", code: "sms_unavailable" })`.
  As every 5xx, the body message is "Something went wrong"; the app switches on the code

## Touches

`apps/api/src/modules/identity` (application `sms-codes.ts`, route `sms-codes.routes.ts`, their
tests), `packages/shared/src/contract/identity.ts` (+ test), `apps/api/openapi.yaml`. Tables: none

## Out of scope

- Retrying the send, or a real SMS provider (B31)
- Giving the send back to the limits when it failed (accepted above)
- The phone and web screens showing `sms_unavailable` (they move to these routes in B152)
- Other B42 hardening (B150)
- Telling per-number vendor refusals apart from an outage: every failure alerts the same way
  until the real provider (B31) shows which refusals are per number
