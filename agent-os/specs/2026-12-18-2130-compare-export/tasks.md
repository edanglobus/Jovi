# Tasks: Compare periods export and Full year chip (B239)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot; issue 262 answer) on 2026-12-18

Every acceptance line traces to Edan's answer on issue 262, `reference/v0-acceptance.md`
(F9/F12), `product-spec.md` (F9, F12, 8.6), or the approved design `reports-and-payroll`.

Test files (named after the source files they test):

- `packages/shared/src/contract/analytics.test.ts` (CE10 body parse)
- `apps/api/src/modules/analytics/application/export-compare.test.ts` (CE1 to CE9, CE22, CE23)
- `apps/api/src/modules/analytics/adapters/http/export-compare.routes.test.ts` (CE9, CE10, CE19
  to CE21, CE23)
- `apps/web/src/features/insights/compare.test.ts` (CE12 file name and ask, CE15 same months,
  CE17, CE18)
- `apps/web/src/features/insights/hooks/use-export.dom.test.tsx` (CE12 to CE14, CE16, CE24)
- `apps/web/src/features/insights/pages/compare-page.dom.test.tsx` (CE11, CE13 to CE15, CE17)

- [x] 1. Save spec documentation; contract `exportCompare` in
      `packages/shared/src/contract/analytics.ts`, exported from `@jovi/shared`
- [ ] 2. Failing tests (red): add `exportCompare` to `analyticsRoutes`, `pnpm contract`
      (`openapi.yaml`); the test files above
- [ ] 3. API: export `readList` and `jobsSheet` from `export-jobs.ts`; `export-compare.ts`;
      `adapters/http/export-compare.routes.ts`; wired in the module door and `app.ts`
- [ ] 4. Web: `compare.ts`, `api.ts`, `hooks/use-export.ts`, `hooks/use-compare.ts`,
      `pages/compare-page.tsx`, words in `src/i18n/en.ts`
- [ ] 5. Docs: `apps/web/AGENTS.md` / `apps/api` notes if a pattern changes
- [ ] 6. `pnpm verify` green, reviewers (code-reviewer, spec-verifier, security-reviewer),
      retro, PR ready
