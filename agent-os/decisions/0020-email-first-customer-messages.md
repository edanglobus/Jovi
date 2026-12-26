# 0020 V0 customer messages go by email; SMS and phone code login move to V1

Status: accepted (Edan, 2026-12-14)
Date: 2026-12-14

## Context

V0 planned one outside integration: customer SMS through Twilio (F6), plus SMS codes for login
(ADR 0013, 0015). US business texting needs A2P 10DLC registration first: a brand, a campaign,
privacy and terms URLs, and carrier review that takes from a few days up to about 4 to 6 weeks.
It also costs about 1.2 cents per text and $20 or more to register. For a one-business pilot this
is the slowest outside step on the path. Email needs only a provider account and a sender domain
(DNS records), costs nothing at pilot volume and can start in a day.

## Decision (Edan agreed, 2026-12-14)

1. **Customer messages in V0 go by email**, when the customer has an email address: the receipt,
   the Google review request, and "on the way" if it is built. No email on the job means no
   message, and the job still closes. SMS comes back in V1 as a second channel (customer picks)
2. **One email port**, `apps/api/src/integrations/email/` (`port.ts`, `<vendor>.ts`, `fake.ts`,
   `index.ts`), like the push port. Business code knows only the port. Provider: **Resend**
   (free tier 3,000 emails a month, 100 a day, enough for the pilot; Postmark is the fallback if
   delivery suffers). Only the adapter and `index.ts` know the vendor name
3. **Config** from env vars, checked at startup by the typed schema (fail fast):
   `EMAIL_PROVIDER` (`fake` by default outside deployed environments), `EMAIL_API_KEY` (secret
   store only), `EMAIL_FROM` (for example `Jovi <messages@mail.example.com>`). The same names in
   every environment, listed in `.env.example` with no values
4. **Every customer email** is in the business's name (business name as the sender name,
   reply-to the owner's login email, B722, #829), has a working unsubscribe link and the business's
   address in the footer (CAN-SPAM), and is sent only after the customer gave the email for this
   purpose. An unsubscribed address gets no more review requests; a receipt the customer asks for
   still goes
5. **Customer email** is an optional field at job create and at close, saved on the customer
6. **No phone code (SMS OTP) login in V0.** Login is email or username + password. Sign up and
   forgot password prove the email with a one-time code sent by email (same limits idea as the
   SMS code in ADR 0015: tries, per address, per IP, daily cap). The API still owns the code and
   mints the Supabase session the ADR 0015 way, so that part of 0015 stands
7. **Tech invites** no longer go by SMS: the app makes the invite link and opens the phone's share
   sheet, so the owner sends it from their own phone (text or WhatsApp, person to person, no
   10DLC). The one-time token with 7-day expiry stays. How a join is proven without a verified
   phone (today it matches the verified phone, ADR 0010, B36) is settled in the login rework spec
   (B130) before it is built, and is shown to Edan there because it is a security choice.
   Since 2026-12-22 (Edan, B477) the owner can also pick email, and then the API sends the link;
   text and WhatsApp still go out from the owner's own phone
8. **Moved to V1**: customer SMS (B30) and phone code login on hosted Supabase (B31). Web login
   (B97, built with a phone code) switches to email or username + password (B134). The invite
   SMS row (B119) waits for V1. B42 (SMS code limits, open PR 127) still merges in
   V0 with the fake SMS, because password login (B37) reuses its session minter. When SMS comes back, start A2P 10DLC registration at least
   6 weeks before the first text, with privacy policy and terms pages live

## Consequences

- No outside wait for the pilot except a sender domain and an email provider account (Edan)
- Customers without an email get no receipt or review request in V0; the owner can still show
  the receipt on the phone. We measure how many jobs have an email during the pilot
- The login spec (`specs/2026-12-13-0840-login/`) and its screens change: Welcome leads with email,
  SMS code screens leave V0. New screens go to Figma first, then `design/` after Edan approves
- Supersedes in part ADR 0013 (SMS code as the main way in) and ADR 0015 point 4 (API sends SMS
  codes); both stay true for V1 when SMS returns
