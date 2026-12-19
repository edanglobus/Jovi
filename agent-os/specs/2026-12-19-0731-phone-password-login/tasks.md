# Tasks: Phone password login screens (B44)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-19
Every line traces to the login spec (`2026-12-13-0840-login`, approved #26), the without-SMS
spec (`2026-12-15-0510-login-without-sms`, approved #210), the new device spec
(`2026-12-18-2330-new-device-login`, B262) and the approved designs named in `shape.md`.

- [x] 1. Save spec documentation (this folder)
- [ ] 2. Red: `test-writer` writes one test per acceptance line (shared step in
      `packages/shared/src/auth`, phone logic in plain `.ts` files under `features/auth` and
      `features/me`)
- [ ] 3. Shared step `logInWithPassword` in `packages/shared/src/auth/email-login.ts`, exported
      from the auth door
- [ ] 4. Phone config: `passwordLogin` on when `EXPO_PUBLIC_EMAIL_LOGIN` is not set; fix the
      `.env.example`, `infra/README.md` and `app-config.ts` comments that say "off until B44"
- [ ] 5. Device id: make once, keep in `deviceStorage`, send with the log in
- [ ] 6. Log in screen and hook (`features/auth`), route `(auth)/log-in`, Welcome button wired,
      i18n
- [ ] 7. `features/me`: Login & security screen (TanStack Query on `getMyLogin`), Me tab row,
      route `login-security`, i18n
- [ ] 8. Mark login spec task 5b done and its "Password screens" lines 1 to 3 checked; line 4
      stays V1
- [ ] 9. `pnpm verify` green, reviewers, retro, PR #460 ready
