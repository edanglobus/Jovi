# References for B134

- Design: `design/web/new-team-actions-job-money-insights-and-log-in-web/auth-log-in-no-phone-code.png` (Figma `211:10481`)
- Reset fields and words: `design/mobile/new-log-in-without-phone-code/` L.5, L.6; phone texts `auth.forgot.*`, `auth.newPassword.*` in `apps/mobile/src/i18n/en.ts`
- API: `packages/shared/src/contract/identity.ts` `logInWithPassword`, `requestPasswordReset`, `confirmPasswordReset`, `startWebSession`
- Shared steps: `packages/shared/src/auth/email-login.ts` (`SessionAdopter`, reset steps)
- Web today: `apps/web/src/features/auth/` (B97 phone code, B118 remembered session), specs `2026-12-14-2205-web-login`, `2026-12-15-0135-web-stay-logged-in`
- Phone adopter: `apps/mobile/src/features/auth/supabase-auth-client.ts` `adoptSession`
