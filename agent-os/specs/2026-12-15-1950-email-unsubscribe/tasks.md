# Tasks: email footer, one-click unsubscribe, suppression list (B125)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-15. Every line traces to
ADR 0020 point 4 (accepted by Edan), product spec F6 and Security (CAN-SPAM), B113 (address) and
B123 (port). The one open product question (on the way to unsubscribed, B128) is out of scope

- [x] 1. Save spec documentation; page contract `contract/page.ts` and `messagingPages`
- [x] 2. Tests (red): token and footer unit tests; config lines in `platform/config.test.ts`;
      page route tests (fake db) and `*.db.test.ts`; pgTAP `supabase/tests/email_suppressions.sql`
      (hash, audit, no update or delete, A vs B, grants); `pageRoutes` in the app route test
- [x] 3. Migration `20261215213000_email_suppressions.sql`: table, RLS, audit, `email_hash`,
      `identity.business_for_email`, `messaging.email_context`, `unsubscribe_target`,
      `unsubscribe_email`, grants
- [x] 4. Config `EMAIL_LINK_SECRET`, `PUBLIC_API_URL` (schema, resend cross-check, summary),
      `.env.example`, Terraform env and commented `secret_env`
- [x] 5. Messaging: `adapters/crypto/unsubscribe-token.ts`, `adapters/db/email.repo.ts`,
      `application/customer-email.ts`, `adapters/http/unsubscribe.page.ts`, door exports,
      mount in `app.ts`; the 1 KiB body limit on `/email/*` is set in `mountMessagingPages`
- [x] 6. Standards: "Pages" section in `api/http-contract.md`; `rls.md` note if needed
- [ ] 7. `pnpm verify` green, reviewers, retro, PR ready
