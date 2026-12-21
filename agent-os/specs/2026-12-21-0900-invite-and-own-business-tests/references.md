# References for B313

- Spec `2026-12-15-0510-login-without-sms` (B130): acceptance "Invite by share sheet and join (B38)",
  shape choice 1 (Edan, 2026-12-18, #210: one person, one login, many roles)
- ADR 0020 point 7 (tech invites go by the owner's share sheet, no SMS in V0), ADR 0010 (one login
  in many businesses)
- Specs `2026-12-21-0300-invite-a-tech-phone` (B38), `2026-12-19-1245-setup-own-business` (B291),
  `2026-12-13-1135-many-businesses` (token hook, B34)
- Backlog B119 (invite SMS, V1, blocked): when it lands, line 1 changes by a new decision
- Code: `apps/api/src/modules/identity/application/invites.ts`, `adapters/http/invites.routes.ts`,
  `adapters/http/invites.routes.test.ts`, `adapters/http/identity.routes.db.test.ts` (`techOf`
  helper), `apps/api/src/app.ts` (`sms`, `email` deps), `integrations/{sms,email}/fake.ts`
- DB: `supabase/migrations/20261219183100_contact_phone_only.sql` (`identity.create_business`),
  `supabase/tests/owner_onboarding.sql`, `login_without_sms.sql`, `access_token_hook.sql`
