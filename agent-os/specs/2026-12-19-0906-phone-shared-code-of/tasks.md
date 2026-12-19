# Tasks: Phone uses the shared codeOf (B280)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-19

- [x] 1. Save spec documentation
- [ ] 2. Red: file guard test in `apps/mobile/src/features/shell/` (no local `codeOf` in `apps/mobile/src`) fails
- [ ] 3. Green: board, calendar, settle-ups import `codeOf` from `@jovi/shared`; settle-up keeps `"internal_error"` fallback inline
- [ ] 4. `apps/mobile/AGENTS.md`: `codeOf` comes from `@jovi/shared`
- [ ] 5. `pnpm verify` green, reviewers (code, spec-verifier), retro, PR ready
