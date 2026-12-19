# Tasks: "Removed person" on money and job rows (B283)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-19
Source: B232 Out of scope (`2026-12-19-2300-tech-deletion-request`), glossary "Removed person"

- [x] 1. Save spec documentation
- [x] 2. Red: tests for each acceptance line (phone: `i18n/index.test.ts`, money, settle-ups,
      board, history, customers, search; web: `i18n/index.test.ts`, money, questions, insights,
      jobs, customers, dashboard)
- [x] 3. Green: `personName` and `"person.removed"` in each app's `src/i18n`; drop the per-feature
      `techName` helpers and the `formerTech` keys; each place in shape.md uses `personName`
      when its id is set
- [x] 4. `apps/mobile/AGENTS.md`, `apps/web/AGENTS.md`: name `personName` in the i18n line
- [x] 5. API tech pay sheet (`analytics/application/export-tech-pay.ts`): "Removed person" for a
      null name, test in `tech-pay.routes.test.ts` (AI review)
- [ ] 6. `pnpm verify` green, reviewers (code, spec-verifier), retro, PR ready
