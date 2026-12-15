# Tasks: Phone refreshes the business time zone (B222)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-15

- [x] 1. Save spec documentation
- [x] 2. Tests (red): `apps/mobile/src/features/shell/time-zone.test.ts` (query options, reread on coming to the front, kept answer on failure, 404 drops it), New job freshness in `apps/mobile/src/features/new-job`
- [x] 3. `shell/time-zone.ts` and `shell/hooks/use-business-time-zone.ts`, exported from the shell door (green)
- [x] 4. Customer card uses the shell hook; New job's zone read gets the same freshness (green), refactor
- [ ] 5. `pnpm verify` green, reviewers (`code-reviewer`, `spec-verifier`), retro, PR ready
