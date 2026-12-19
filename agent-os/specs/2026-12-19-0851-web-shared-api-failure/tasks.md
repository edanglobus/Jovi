# Tasks: Web uses the shared ApiFailure (B279)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-19

- [x] 1. Save spec documentation
- [ ] 2. Red: `packages/shared/src/contract/api-failure.test.ts` (move the web test, import `codeOf` from shared) fails
- [ ] 3. Green: add `codeOf` to shared `api-failure.ts`, export from `packages/shared/src/index.ts`
- [ ] 4. Web imports from `@jovi/shared`; delete `apps/web/src/api-failure.ts` and its test
- [ ] 5. `pnpm verify` green, reviewers (code, spec-verifier), retro, PR ready
