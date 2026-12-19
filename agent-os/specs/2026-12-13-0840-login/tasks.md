# Tasks: Log in

Status: approved; the two open items in shape.md were closed by task 3a (B43, ADR 0015). Tasks 1,
2, 3a and 4 are done; the others are B42, B37, B44 and B38
Spec approved by: Edan on 2026-12-13 (issue #26, project thread)

- [x] 1. Save spec documentation and screen mockups (`design/app/00-login`, now replaced by the Figma sync in `design/mobile/onboarding-and-login`; `design/brand`)
- [x] 2. B11 (PR #76, spec `2026-12-14-1120-app-shell`): screens Welcome (phone only), Phone number and SMS code in apps/mobile from `@jovi/ui`, TDD,
      against Supabase phone OTP through the app's auth client with a fake in tests. No new API
      route in B11; B43 decides any API auth route. Fake SMS only: no real SMS until B42 and
      B43 are done (B31)
- [x] 3a. B43 auth spike (ADR 0015, proof in `spike/`): the API mints the session with admin
      link + verify and the secret key, owns the SMS code and counters; Supabase phone provider off
- [x] 3. B42 (after 3a): SMS code owned by the API: routes, limits and the `SessionMinter` port, behind the SMS port with a fake, TDD (spec `2026-12-14-2030-sms-code-limits`). Moving B11's screens from Supabase phone OTP to the API is a follow-up row
- [x] 4. B39: design Forgot password and Me > Login & security; Edan approved 2026-12-13 (Figma sync)
- [x] 5. B37 (after REST contract PR #24 and 3a): password login API (own Argon2 hash, ADR 0013),
      username rules, lockout, audit, TDD
      Built with the changes of spec `2026-12-15-0510-login-without-sms` (no SMS); which lines
      it builds and defers: that spec's `shape.md`, "B37 build"
- [x] 5b. B44 (after B37): screens Email or username, Wrong password and Me > Login & security, turn on `passwordLogin`,
      TDD
- [ ] 6. B38: invite screen Invitation (Join sheet), TDD
