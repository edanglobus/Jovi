# Shape: Forgot password hides a failed send (B468)

From the review of #725. Finishes choice 3 of B132 (`../2026-12-15-0510-login-without-sms/`):
forgot password answers the same for a known and an unknown name.

## Problem

Only a known name sends an email, so two things still tell who has an account:

1. **The answer.** The send fails: a known name gets 503 `email_unavailable`, an unknown one 202
2. **The time.** A known name waits for the vendor, up to its 10 s timeout. An unknown one waits
   the running average of past sends (`createSendPadding`, 300 ms at first). A slow or hung
   vendor makes the two easy to tell apart, also once both answer 202

## Decisions

- **`POST /auth/password-resets` never answers `email_unavailable`.** Past the limits it is always
  202 with the same body. The 429s stay: they count both kinds of name the same
- **Every 202 of this route comes after one fixed time**, `RESET_ANSWER_MS` = 2000, a constant
  counted from when the request is stored. A known name sends inside that time, an unknown one
  only waits. Longer than a normal send, so a normal email is out before the answer
- **A send still running at 2 s counts as failed**: log, alert and answer. Its late result is
  dropped, and a late error must be caught (an unhandled one is a crash line). The email may still
  arrive, and its code works. Not "answer first, send after": Cloud Run slows the CPU after the
  answer (`cpu_idle`), so emails and alerts could get lost
- **Log and alert as today**, now the only sign of a failure: one ERROR line
  `email_code_send_failed` and one `ErrorReporter` capture with that `alert`. Both hold a
  constant `reason`: `too_slow` (still sending at 2 s) or `failed`. No name, address, code or
  vendor text
- **Known gap**: today this alert reaches only the logs. The `ErrorReporter` is a no-op until Sentry
  is set up, and `infra/` has no Cloud Monitoring alert. Nothing new is built here, but a failed
  reset also no longer counts as a 5xx, so that alert setup matters more (follow-up)
- The code row stays and counts, as before. The person can ask again after 30 s

## Not changed

- **Sign up**: a free and a taken address both send one email, so a 503 says nothing
- **Delete account**: the code goes to the signed-in person's own email. Nothing to hide
- **Email change** has the same leak (a taken address sends nothing, so only a free one can get
  503), but needs a login and the current password. Out of scope, reported as a follow-up. It
  keeps `createSendPadding`, and a reset's send still counts in that average

## Contract

| Method | Path                    | Access | Answer                | Errors                                                              |
| ------ | ----------------------- | ------ | --------------------- | ------------------------------------------------------------------- |
| POST   | `/auth/password-resets` | public | 202, body not changed | 400, 429 `resend_too_soon`, 429 `rate_limited`, 503 `database_busy` |

Only `email_unavailable` goes. Installed apps are fine: they get a 202 they already know.

## Tests

- The wait is passed in (a clock or sleep the tests own, through `createApp` for route tests).
  No test waits 2 real seconds, and no test timeout is raised
- The two "Send padding" tests that use a reset describe the old wait. The time lines here replace
  them; the padding itself stays covered through email change

## Touches

`apps/api/src/modules/identity`, `packages/shared/src/contract/identity.ts`, `apps/api/openapi.yaml`,
the B132 spec. No table, no screen, no new words.
