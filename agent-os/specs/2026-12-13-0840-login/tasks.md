# Tasks: Log in

Status: approved, with two open items in shape.md closed by task 3a (B41). This PR does task 1
only; the others are B11, B41, B40, B39, B37 and B38
Spec approved by: Edan on 2026-12-13 (issue #26, project thread)

- [x] 1. Save spec documentation and screen mockups (`design/app/00-login`, `design/brand`)
- [ ] 2. B11: screens 0.1 (phone only), 0.4 and 0.5 in apps/mobile from `@jovi/ui`, TDD,
      against Supabase phone OTP through the app's auth client with a fake in tests. No new API
      route in B11; B41 decides any API auth route. Fake SMS only: no real SMS until B40 and
      B41 are done (B31)
- [ ] 3a. B41 auth spike (before B40 and B37): prove how the API makes a Supabase session
      after its own check, and who owns the SMS code and its counters; name the keys; update
      shape.md and write a new ADR
- [ ] 3. B40 (after 3a): SMS code limits behind the SMS port with a fake, TDD
- [ ] 4. B39: design Forgot password and Me > Login & security; Edan reviews it
- [ ] 5. B37 (after REST contract PR #24 and 3a): password login API (own Argon2 hash, ADR 0012),
      username rules, lockout, audit, screens 0.2 and 0.3, TDD. Large: ship as two PRs, API
      first, then screens
- [ ] 6. B38: invite screens 0.6 and 0.7, TDD
