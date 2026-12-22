# References for B324

- API and limits: `packages/shared/src/contract/identity.ts` (`getAccountDeletion` and the two after it)
- Code step to copy: `apps/mobile/src/features/me/change-email-form.ts`, `screens/EmailChangeCodeScreen.tsx`
- Log out: `apps/web/src/features/auth/session-owner.ts`, spec `../2026-12-22-2004-web-session-order/`;
  phone `apps/mobile/src/features/auth/sign-out.ts`
- Unsent work: `apps/mobile/src/features/shell/sign-out-warning.ts`,
  `apps/mobile/src/features/tech-job/close-outbox.ts`, spec `../2026-12-18-2000-sign-out-warning/`
- Sweep at start and session end to copy: `apps/mobile/src/features/my-schedule/hooks/phone-reads.ts`
- Export: `apps/mobile/src/features/history/hooks/use-export.ts`, `apps/web/src/features/insights/hooks/use-export.ts`
- Edan's answers: issue #623
