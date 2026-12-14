# 0015 How the API makes a Supabase session, and who owns the SMS code

Status: proposed (result of the B43 spike; Edan accepts it by merging)
Date: 2026-12-14

## Context

ADR 0013: Supabase holds no password, the API checks its own Argon2 hash, and on a right
password the API must hand back a normal Supabase session. That ADR left two questions open:
how the API makes that session, and who owns the SMS code and its try counters (B42). B43 ran a
real local Supabase Auth (GoTrue, CLI 3.6) and tried each way. The proof is in
`specs/2026-12-13-0840-login/spike/` (`proof.mjs`, logs `results-*.log`, steps in its README).

## Result of each way

| Way                                   | Result                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| ------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| a. admin `generate_link` + `verify`   | **Works** with one change: the user needs an email. Phone-only users fail (`An email address is required`). With a placeholder email on the user it gives a real session: `auth.sessions` row, refresh token, the access token hook runs (the real `identity.custom_access_token_hook` added `businesses`), one-time link, deleting sessions kills refresh and the access token. Works with the email provider **off**. Needs the secret key |
| b. API signs its own ES256 JWT        | **Does not work for us.** No session row, no refresh token, no hook. A token with a made-up `session_id` is refused; one without it is accepted and **stays valid after sessions are deleted** until it expires, so B29 and B46 do not cover it                                                                                                                                                                                              |
| c. random password + password sign-in | Works (session, hook), but needs the secret key **and** writes a hash into `auth.users`, so the shape.md trigger refuses it. A narrower trigger (allow it when the same call sets an `app_metadata` marker) fails too: GoTrue writes the hash and the metadata in separate statements. Not chosen                                                                                                                                            |
| d. other                              | Docs search found no other supported call. One more found by test: **hook-delivered OTP** (API calls `/otp`, the Send SMS hook hands it the code, API calls `/verify`). Works with the publishable key only, but refused client calls to `/otp` still spend the project-wide hourly SMS cap, so any client can starve every API login (proved), and a user can get one code per `max_frequency` (60 s on hosted). Not chosen                 |

Also found: GoTrue has **no try cap per code** (12 wrong codes, then the right one still works),
so with Supabase phone OTP the API cannot enforce B42's 5 tries. Wrong tries go from the app
straight to Supabase.

## Decision

1. **Way a.** The API makes the session itself, after its own check (password or SMS code):
   admin `generate_link` (magiclink) then `verify` with the `hashed_token`. It needs the Supabase
   **secret key** (`sb_secret_...`, env `SUPABASE_SECRET_KEY`; the legacy `service_role` JWT also
   works, we do not use it). The key lives only in one adapter behind a port (for example
   `SessionMinter` in `apps/api/src/integrations`) with a fake, read from the secret store, never
   in the app, never logged. The secret key can do everything Auth can, so the adapter exposes
   only "mint a session for this user id"
2. **Placeholder email.** The API gives every user an email like `<random uuid>@login.invalid`
   when it creates the user (one admin call with the phone, `phone_confirm` and `email_confirm`).
   It is not personal and never shown. The Supabase email provider stays off; the real email, the
   username and the password hash stay in `identity` only. Before minting, the adapter reads the
   email from the user's own row (a client with a session may try to change it)
3. **Turn the Supabase phone provider off** (Auth > Providers > Phone), email stays off. Clients
   with the publishable key then cannot ask for a code, sign up, or sign in by password
   (`phone_provider_disabled`, `email_provider_disabled`; proved). This also settles ADR 0013's
   worry that a client could call password sign-in directly. A client keeps only: refresh,
   read its own session, sign out
4. **The API owns the SMS code and every counter** (B42): it makes the 6-digit code, sends it
   through the SMS port, counts tries, sends and IPs, and on a right code creates the user if new
   (admin create) and mints the session as in 1. Supabase's phone OTP is not used, so the Send SMS
   hook is not needed. Code and password logins share one session path

No unsafe gap exists, so Edan's Teams plan or "no password in V0" choice is **not needed**.

## Consequences

- B11's screens call Supabase phone OTP from the app today. They must move to API routes (B42
  adds them; contract first, ADR 0012). Until then the dev project keeps its phone provider on
  with fake numbers only, as today
- B37 and B42 both use the `SessionMinter` port; the first user of it adds it. B37 also adds the
  email column to the `auth.users` trigger rules so a client cannot change the placeholder
  (locally the change failed with a 500 because email is off; recheck on hosted)
- Pitfall: `generate_link` for an email nobody has **creates a stray user**. The adapter mints
  only for an email it just read from an existing user row
- Limits seen locally: 60 mints in a row from one IP had no 429. Hosted rate limits (token
  verifications per IP, all API traffic shares one IP) must be checked and raised if needed on
  the first hosted project (B31), together with: hosted accepts the secret key on
  `/auth/v1/admin/*` with the email provider off, and that the real `follow_auth_phone` trigger
  keeps `identity.users` right with the placeholder email (it fired without error in the spike;
  its effect was not asserted)
- A session made this way has `amr` `otp` for both password and code logins; if the app must
  tell them apart, the API records the method in the audit log
