# Tasks: More monthly breakdowns (B192)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-15

- [x] 1. Save spec documentation (`shape.md` holds the contract change)
- [ ] 2. Failing tests (red), kept local: apply the contract from `shape.md` in `packages/shared/src/contract/analytics.ts` and `src/index.ts`, run `pnpm contract`, stage `apps/api/openapi.yaml`; add the new fields to B191 fixtures and exact-shape assertions; contract tests; SQL tests in `supabase/tests` (sums, time zone, job time, null lines, order, scope own, other business); route tests in `insights.routes.test.ts`; web `breakdowns.test.ts` (payment highlight words)
- [ ] 3. Migration: drop and create `jobs.done_in` with `payment_method`, `paid_to`, `lead_source`, job time; replace `analytics.breakdowns_of` (new lists, `top_payment_method`)
- [ ] 4. API: `breakdowns.repo.ts` row schema and mapping, `get-month-breakdowns.ts` if it shapes the answer
- [ ] 5. Web: `breakdowns.ts` `top_payment_method` card; words in `src/i18n/en.ts`
- [ ] 6. `pnpm verify` green, reviewers (code, spec, security, db), retro, PR ready
