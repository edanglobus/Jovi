# Acceptance: a limit on email changes, and three old functions go

Each line becomes one test with the same words. "Free" and "taken" are the new address: nobody's, or
another person's login email.

## Email changes (`password-logins.routes.test.ts`) (B585)

- [ ] Given a person who asked for 5 email changes in 24 hours, each to another address and more than an hour apart, when they ask for a 6th, then the answer is 429 `rate_limited` with `Retry-After` until the 24 hours end, and no email goes out
- [ ] Given a person at that limit, when 24 hours have passed since the first one, then they can ask again and the code goes out
- [ ] Given a person at that limit, when they ask for a free and a taken address, then both get the same 429
- [ ] Given a person who asked for 4 changes to taken addresses and 1 to a free one, when they ask again, then it is refused: both kinds count
- [ ] Given a person who asked for the 5th change, when they type its code, then the email changes and the notice goes to the old address

Already tested, must stay green: the 30 s, address, IP and day limits, and the notice that always goes out.

## Old functions (pgTAP `supabase/tests/drop_old_overloads.sql`) (B576)

- [ ] Given the migrated database, when its functions are read, then `dispatch.send_offers`, `identity.create_invite` and `identity.resend_invite` each exist once, with 4, 7 and 6 arguments
- [ ] (kept) Given the tests that called the old ones, when they call the newer ones with null for the new arguments, then every answer they expect is the same

## Permissions

- [ ] Given a person at the limit, when another person of the same business asks for an email change, then they get 202
- [ ] Given 5 email change requests with a wrong current password, when the 15 minute lockout is over and the person gives the right one, then all 5 of their changes are left
- [ ] Given the three functions that stay, when their grants are read, then `jovi_api` may run them, and anon, authenticated and service_role may not

An email change is the caller's own login, not tied to a business.

## Out of scope

- The app's words for this 429: "Too many tries. Wait a few minutes, then try again." is too short a wait here. A mobile row
- Holding back or limiting the notice itself: it warns a person whose account may be stolen
- One person with many accounts: sign up has its own limits
