# References: Phone password login screens (B44)

- Login spec `2026-12-13-0840-login` ("Password screens (B44)", task 5b)
- Without-SMS spec `2026-12-15-0510-login-without-sms` (choices 4, 5, 6; "B37 build"; B132
  Welcome)
- New device spec `2026-12-18-2330-new-device-login` (B262, device id from clients)
- ADR 0013, 0015, 0020
- Designs: `design/mobile/new-log-in-without-phone-code/` (L.1 Welcome, L.2 Log in),
  `design/mobile/onboarding-and-login/onboarding-and-login-email-or-username-wrong-password.png`,
  `design/mobile/new-account-access-and-roles/account-login-and-security-password-set.png`
- Contract: `packages/shared/src/contract/identity.ts` (`logInWithPassword`, `getMyLogin`)
- Code read: `apps/mobile/src/features/auth` (B132 screens, `email-login-draft.ts`),
  `packages/shared/src/auth/email-login.ts`, `packages/shared/src/config/app-config.ts`
