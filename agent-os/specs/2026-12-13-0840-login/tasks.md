# Tasks: Log in

Status: approved, with two open items in shape.md closed by task 3a (B43). This PR does task 1
only; the others are B11, B43, B42, B39, B37, B44 and B38
Spec approved by: Edan on 2026-12-13 (issue #26, project thread)

- [x] 1. Save spec documentation and screen mockups (`design/app/00-login`, now replaced by the Figma sync in `design/mobile/onboarding-and-login`; `design/brand`)
- [x] 2. B11 (PR #76, spec `2026-12-14-1120-app-shell`): screens Welcome (phone only), Phone number and SMS code in apps/mobile from `@jovi/ui`, TDD,
      against Supabase phone OTP through the app's auth client with a fake in tests. No new API
      route in B11; B43 decides any API auth route. Fake SMS only: no real SMS until B42 and
      B43 are done (B31)
- [ ] 3a. B43 auth spike (before B42 and B37): prove how the API makes a Supabase session
      after its own check, and who owns the SMS code and its counters; name the keys; update
      shape.md and write a new ADR
- [ ] 3. B42 (after 3a): SMS code limits behind the SMS port with a fake, TDD
- [x] 4. B39: design Forgot password and Me > Login & security; Edan approved 2026-12-13 (Figma sync)
- [ ] 5. B37 (after REST contract PR #24 and 3a): password login API (own Argon2 hash, ADR 0013),
      username rules, lockout, audit, TDD
- [ ] 5b. B44 (after B37): screens Email or username, Wrong password and Me > Login & security, turn on `passwordLogin`,
      TDD
- [ ] 6. B38: invite screen Invitation (Join sheet), TDD
