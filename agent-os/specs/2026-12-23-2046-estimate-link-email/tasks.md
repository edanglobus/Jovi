# Tasks: an old estimate link stops after the email is corrected (B533)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-23

- [x] 1. Spec
- [ ] 2. Red: `supabase/tests/estimate_link_email.sql` (rule, `email_changed`, grants, old calls), `estimate-token.test.ts`, `estimate.page.db.test.ts` (link, races, listener)
- [ ] 3. Migration `20261224020000_estimate_link_email.sql`; `business_isolation.sql`
- [ ] 4. Token, `estimate-email.ts`, `estimate-page.ts`, both repos and ports, `showEstimate` summary
- [ ] 5. Docs: `architecture.md` (estimate email), `supabase/AGENTS.md` (B333 lines), the Known risk of the first spec points here
- [ ] 6. Reviews (code, spec, security, db), `pnpm verify`, `pnpm test:db`, retro, PR ready
