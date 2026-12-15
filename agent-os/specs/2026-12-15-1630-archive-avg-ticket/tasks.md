# Tasks: Avg. ticket on the web monthly archive (B210)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-15
(Every line traces to product spec F9/F12, v0-acceptance "F9, F12" and the approved design; no
new product decision. The average rule is B26's.)

- [x] 1. Save spec documentation
- [ ] 2. Failing tests (red) and the contract: `historyMonthSchema.averageCents` (shape.md),
      `pnpm contract`; `supabase/tests/history_months.sql`; `archive.routes.test.ts`;
      web `archive.test.ts` and `pages/archive-page.test.tsx`; fixtures in
      `apps/mobile/src/features/history/archive.test.ts` and other `HistoryMonth` fixtures
- [ ] 3. Migration `20261215163000_archive_average.sql` (`create or replace analytics.history_months`)
- [ ] 4. `adapters/db/archive.repo.ts` reads `average_cents`
- [ ] 5. Web: `archive.ts` `average`, `pages/archive-page.tsx` Avg. ticket column
- [ ] 6. Docs: B189 shape Out of scope line points here
- [ ] 7. `pnpm verify` green, reviewers (code-reviewer, spec-verifier, security-reviewer, db-reviewer), retro, PR ready
