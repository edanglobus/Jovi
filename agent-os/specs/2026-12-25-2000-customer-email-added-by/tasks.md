# Tasks: the owner sees who added a customer's email (B596)

Status: approved
Spec approved by: Edan (backlog row, derived by autopilot) on 2026-12-25

Traces: backlog row B596; `2026-12-24-0620-customer-email-after-close` ("What stays open", "Out of scope").

- [x] 1. Spec
- [x] 2. Red (`test-writer`): `customer_email_added_by.sql`; contract field and `pnpm contract`; the two route tests;
      `customer-panel.dom.test.tsx`; the phone's `customer-page.test.ts`
- [x] 3. Green, database: the migration, after checking the newest name again
- [x] 4. Green, API: `customers.repo.ts` (`cardFields`, `toCard`)
- [x] 5. Green, apps: `CustomerDrawer`, `customerFacts`, the two texts; measure the bundle
- [x] 6. `supabase/AGENTS.md`: one line next to B496
- [x] 7. Look at the web panel, wide and at 393 px (built app, real API and database)
- [ ] 8. `pnpm verify` and `test:db` green, reviewers (code, spec, security, db), retro, PR ready
