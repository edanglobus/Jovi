# Tasks: job text rules, hidden address, safe undo (B524, B531, B514)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-23 (security reviews of #762, #776, #793, #799)

- [x] 1. Spec
- [ ] 2. Red: contract tests (`jobs.test.ts`), `control-characters` test for `oneLine`, route tests on a real database (`create`, `own-jobs`, `job edit`, `calendar`), pgTAP in `calendar_customer_fields.sql` and `undo_own_job.sql`, form and block tests in both apps
- [ ] 3. Contract: input-only custom fields schema, shared name, address and notes pieces, `oneLine`; the 400 lines and the calendar `describe`; `pnpm contract`
- [ ] 4. Migration `20261223239000_calendar_address_and_undo_order.sql`
- [ ] 5. Apps: `toCreateBody` in both, web `dayBlockLine` and `AssignDrawer`, phone `Block`
- [ ] 6. Docs: `standards/database/rls.md` line; `supabase/AGENTS.md` (undo reads `tech_adds` before the lock and again after); the migration named in `calendar.repo.ts`
- [ ] 7. `pnpm verify` green, reviewers (code, spec, security), retro
