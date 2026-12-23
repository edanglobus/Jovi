# Shape: Email change hides a failed send (B510)

From the reviews of #764. Does for the email change what B468
(`../2026-12-23-0034-forgot-password-same-answer/`) did for forgot password.

## Problem

Only a free new address sends an email, so `POST /v1/me/email` still tells who has an account:

1. **The answer.** The send fails: a free address gets 503 `email_unavailable`, a taken one 202
2. **The time.** A free address waits for the vendor (up to its 10 s timeout), a taken one the
   running average of past sends. A slow or hung vendor makes the two easy to tell apart

The caller is logged in and gave the current password, so this is a smaller leak than B468's.

## Decisions

- **Past the password check and the limits, the answer is always the same 202**, after the same
  fixed 2 s from when the request is stored. Never `email_unavailable`. The 422 and 429s stay:
  they say nothing about the new address
- **One shared helper**: the send and wait inside `requestPasswordReset` move to one function in
  `email-codes.ts` that both use. One constant too: `RESET_ANSWER_MS` gets a name that fits both.
  Not a second copy
- **Same log and alert** as B468: one ERROR line and one alert `email_code_send_failed`, `reason`
  `too_slow` or `failed`, and the route. No address, code or vendor text. B509's alert covers both
- **`createSendPadding` goes**: nothing waits the average any more. Sign up and delete account
  always send one email, so they need no wait
- The code row stays and counts, as before. A late email's code still works

## What the person sees when nothing arrives

No screen changes. The code step opens as for any email change (`EmailChangeCodeScreen`):

- For 30 s: "Didn't get it? Check spam, or send a new code in 0:24". Then **"Send a new code"**, which
  asks again with the password still in memory. "Edit" goes back to fix the address
- The old email keeps working until a code is confirmed, so nobody is locked out
- **The cost**: during an email outage the step still says "Sent to {email}", where today it says
  try again. Telling them would tell who has an account. The team hears it through the alert
- "Send code" takes at least 2 s. The button already shows it is sending

## Contract

| Method | Path           | Access    | Answer                | Errors                                                                                  |
| ------ | -------------- | --------- | --------------------- | --------------------------------------------------------------------------------------- |
| POST   | `/v1/me/email` | signed_in | 202, body not changed | 400, 422 `login_failed`, 429 `resend_too_soon`, 429 `rate_limited`, 503 `database_busy` |

Only `email_unavailable` goes. Installed apps are fine: they get a 202 they already know.

## Tests

- Route tests own the wait through `createApp({ sleep })`, as B468's do. No real 2 s waits
- The "Send padding" tests of the email change and of the average describe the removed wait: the
  time lines here replace them. The sign up one (both send, neither waits) stays, and so do B468's

## Touches

`apps/api/src/modules/identity`, `packages/shared/src/contract/identity.ts`,
`apps/api/openapi.yaml`, notes in the B132 and B278 specs. No table, no screen, no new words.
