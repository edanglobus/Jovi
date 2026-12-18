# Acceptance: SMS code login with limits and real client IP (B42)

Sources: `reference/product-spec.md` 8.6 (phone + SMS code, rate limits per phone and IP), login
spec `2026-12-13-0840-login` (numbers, client IP, trade-offs), ADR 0015 (API owns the code,
`SessionMinter` requirements), `reference/v0-acceptance.md` (login by phone and SMS code).
Vitest for the API, pgTAP for the tables. Each line is one test with the same words. Two lines
carry login spec lines (6th send refused, two first logins at once).

## Contract

- [ ] Given the contract, when `sendSmsCode` is read, then it is `POST /auth/sms-codes`, public, answers 202 `{ resendAfterSeconds, expiresInSeconds }` and lists 429 `resend_too_soon` and 429 `rate_limited`
- [ ] Given the contract, when `verifySmsCode` is read, then it is `POST /auth/sms-codes/verify`, public, answers 200 `{ session: { accessToken, refreshToken, expiresAt } }` and lists 422 `code_invalid`, 429 `rate_limited` and 503 `auth_unavailable`
- [ ] Given a body over 256 KiB, when it is posted to `/auth/sms-codes`, then 413 `body_too_large` and no code is made

## Send a code

- [ ] Given a valid US phone, when a code is asked for, then 202 with `resendAfterSeconds` 30 and `expiresInSeconds` 600, and the fake SMS got one text with a 6-digit code to the E.164 phone
- [ ] Given a phone with an account and one without, when a code is asked for each, then both answers are the same and no account lookup runs
- [ ] Given a bad phone, when a code is asked for, then 400 `validation_failed` and nothing is sent or stored
- [ ] Given a code sent 29 s ago, when another is asked for the same phone, then 429 `resend_too_soon` and nothing is sent; at 30 s it works
- [ ] Given a second code for a phone, when the first code is then tried, then 422 `code_invalid` (only the newest code works)
- [ ] Given a stored code, when the table is read, then it holds only HMACs of the phone, IP and code, never the raw values

## Limits

- [ ] Given 5 codes sent to one phone in the last hour, when a 6th is asked for, then 429 `rate_limited` and nothing is sent; after the hour it works
- [ ] Given 20 codes sent from one address in the last hour, when one more is asked for any phone from it, then 429 `rate_limited`; from another address it works
- [ ] Given a refused address, when a code is asked for a phone from it, then that phone's hourly sends are not spent
- [ ] Given 500 codes sent today (UTC) for all phones, when one more is asked for, then 429 `rate_limited`; after UTC midnight it works
- [ ] Given 499 codes sent today, when the 500th is sent, then one `sms_daily_cap_reached` alert goes to the error reporter and an `error` log; the 501st refusal logs `warn` and sends no second alert
- [ ] Given two sends at once that would both pass the last free place of a cap, when they run, then only one is sent
- [ ] Given a code sent before the hourly cap was hit, when a 6th send is refused, then the earlier code still works
- [ ] Given a refused call, when it is logged, then the log has the limit name and no phone, IP or code
- [ ] Given code rows older than 2 days, when a new code is sent, then they are deleted

## Client IP

- [ ] Given `TRUSTED_PROXY_COUNT` 1 and `X-Forwarded-For: 6.6.6.6, 1.2.3.4`, when the client IP is read, then it is `1.2.3.4`
- [ ] Given `TRUSTED_PROXY_COUNT` 2 and `X-Forwarded-For: 6.6.6.6, 1.2.3.4, 10.0.0.1`, when the client IP is read, then it is `1.2.3.4`
- [ ] Given `TRUSTED_PROXY_COUNT` 2 and a header with one entry, or no header, when the client IP is read, then it is `unknown`, never the socket address
- [ ] Given `TRUSTED_PROXY_COUNT` 0, when the client IP is read, then it is the socket address, else `unknown`
- [ ] Given 20 sends with no `X-Forwarded-For`, when one more comes with none, then 429 `rate_limited` (`unknown` is counted, never skipped)
- [ ] Given a caller who puts forged entries before the real one, when they change the forged entries, then they still share one limit
- [ ] Given IPv6 client addresses, when they are keyed for limits, then all addresses of one /64 share one key and IPv4 or unknown stay as they are
- [ ] Given 20 codes sent from addresses in one IPv6 /64, when one more comes from another address in that /64, then 429 `rate_limited`; from another /64 it works
- [ ] Given env without `TRUSTED_PROXY_COUNT` or without `LIMITS_HMAC_SECRET` (or shorter than 32 characters), when config loads, then it fails and names the variable, never its value
- [ ] Given `.env.example` and Terraform, when compared with the API schema, then `TRUSTED_PROXY_COUNT`, `LIMITS_HMAC_SECRET` and `SUPABASE_SECRET_KEY` are in all of them (the secrets as `secret_env`)

## Verify a code

- [ ] Given a code just sent, when the right code is posted, then 200 with the minted session, the code is spent and a second use answers 422 `code_invalid`
- [ ] Given a phone with no account, when the right code is posted, then a user is created with that phone and a placeholder email `<uuid>@login.invalid`, and the session is for that user
- [ ] Given a phone with an account, when the right code is posted, then no user is created and the session is for that account
- [ ] Given a code, when a wrong code is posted 4 times, then each answers 422 `code_invalid` and the right code still works on the 5th try
- [ ] Given a code with 4 wrong tries, when a 5th wrong code is posted, then 422 `code_invalid` and the right code no longer works
- [ ] Given a code sent 10 minutes ago, when the right code is posted, then 422 `code_invalid`
- [ ] Given a phone that was never sent a code, when any code is posted, then 422 `code_invalid` with the same message as a wrong code
- [ ] Given a phone with no live code, when a code is posted, then the code is still compared once in constant time, like a wrong code
- [ ] Given a code that is not 6 digits, when it is posted, then 400 `validation_failed` and no try is counted
- [ ] Given 20 verify calls from one address in 15 minutes, when one more comes, then 429 `rate_limited` and no try is counted on the code
- [ ] Given the minter fails before the session was issued, when the right code is posted, then 503 `auth_unavailable`, the code is not spent and its tries are unchanged
- [ ] Given two right-code posts at once, when they run, then only one gets a session
- [ ] Given a right code whose session is still being minted, when another code is sent meanwhile, then the send is not kept waiting
- [ ] Given a phone held only by a removed person, when the right code is posted, then 422 `code_invalid` and no session is made (interim answer until issue #130)

## SessionMinter (Supabase adapter, fetch faked)

- [ ] Given a user id, when a session is minted, then the adapter reads `GET /admin/users/{id}`, calls `generate_link` (magiclink) then `verify` with the `hashed_token`, and returns only access token, refresh token and expiry
- [ ] Given a missing user, when a session is minted, then it fails closed with no link made
- [ ] Given a user whose email is not the placeholder in `identity.login_emails`, when a session is minted, then it refuses, makes no link and reports an alert
- [ ] Given `generate_link` or `verify` fails, when the error is logged, then no `hashed_token`, `email_otp`, `action_link` or secret key is in the log or the error (fake logger)
- [ ] Given admin create answers "phone exists", when `ensurePhoneUser` runs, then it looks the user id up with `identity.user_id_by_phone` (over `auth.users`) and creates nothing
- [ ] Given a user with no placeholder email (made by Supabase phone OTP), when `ensurePhoneUser` runs, then one admin update gives a placeholder and it is stored in `identity.login_emails`
- [ ] Given a user who already has a real email and no placeholder, when `ensurePhoneUser` runs, then the email is never overwritten and nothing is stored
- [ ] Given a phone held only by a removed person, when `ensurePhoneUser` runs, then it answers no user and makes no Supabase call (interim answer until issue #130)
- [ ] Given two first logins for one new number at once, when both run, then one user exists and both get a session for it
- [ ] Given no `SUPABASE_URL` or no `SUPABASE_SECRET_KEY`, or a key not starting with `sb_secret_`, when the minter is built, then it is the unavailable minter (verify answers 503)
- [ ] Given a session is minted, when it is logged, then the log is `session.minted` with user id and method `sms_code` and nothing else personal

## Permissions and data (pgTAP)

- [ ] Given `anon` or `authenticated`, when they select, insert, update or delete `identity.sms_codes`, `identity.sms_verify_attempts` or `identity.login_emails`, then they are refused
- [ ] Given `jovi_api`, when it uses those tables, then it has no table privilege and reads and writes them only through the definer functions
- [ ] Given the three tables, when RLS is checked, then RLS is on and there is no policy
- [ ] Given `identity.user_id_by_phone`, when `jovi_api` calls it, then it returns only the id of a live user with that phone; `authenticated` cannot call it
- [ ] Given `identity.phone_is_removed`, when `jovi_api` calls it, then it is true only for a phone held by removed people alone; `authenticated` cannot call it
- [ ] Given `identity.login_emails`, when an email not ending in `@login.invalid` or a second row with the same email is inserted, then it is refused

## Out of scope

- Phone and web screens moving to these routes, real SMS (B31), forgot-password codes and
  password login (B37), a login log row per login (Edan, issue #130: separate `audit.login_events`,
  no business; row B229). A removed person keeps `code_invalid` (Edan, issue #130: final answer)
- Two login spec lines B42 changes on purpose (the login spec now says so): a wrong code answers
  one `code_invalid` with no tries left, and `TRUSTED_PROXY_COUNT` 0 is allowed for local dev
