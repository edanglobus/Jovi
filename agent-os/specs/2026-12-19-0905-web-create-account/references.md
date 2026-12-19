# References for B275

- Designs: `design/web/new-team-actions-job-money-insights-and-log-in-web/auth-create-account-default.png` (211:10524), `.../auth-log-in-no-phone-code.png` (211:10481, the link); `design/mobile/new-log-in-without-phone-code/log-in-email-code-default.png` (L.4); `design/web/new-business-setup-team-and-roles/setup-business-details-step-1.png` (154:9129)
- API: `packages/shared/src/contract/identity.ts` `sendSignUpCode`, `signUp`, `createBusiness`, `updateBusinessDetails`
- Shared steps: `packages/shared/src/auth/email-login.ts`; trade packs `packages/shared/src/trade-packs`
- Web today: `apps/web/src/features/auth/` (B134 log in and reset code step, `web-auth.ts` `pageFor`, `auth-gate.ts`, `AuthGate.tsx`)
- Phone equivalent: `apps/mobile/src/features/auth/screens/CreateAccountScreen.tsx`, `EmailCodeScreen.tsx`
