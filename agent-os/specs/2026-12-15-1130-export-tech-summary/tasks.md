# Tasks: Excel export gains a summary per tech sheet (B193)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-15

- [x] 1. Save spec documentation
- [ ] 2. Tests (red): move the two B27 per tech checks from Summary to Per tech; add the acceptance lines in `apps/api/src/modules/analytics/adapters/http/export.routes.test.ts`
- [ ] 3. `export-jobs.ts`: Summary keeps business lines; new Per tech sheet (integer cents, average half up) (green), refactor
- [ ] 4. `pnpm verify` green, reviewers (`code-reviewer`, `spec-verifier`, `security-reviewer`), retro, PR ready
