# Tasks: A 401 for a held token counts (B491)

Status: approved
Spec approved by: Edan (bug found in review of #712, derived by autopilot) on 2026-12-23

- [x] 1. Prove the fault and save spec documentation
- [ ] 2. Failing tests from `acceptance.md` in `session-owner.test.ts` (red). Row 61 may pass already: it guards
- [ ] 3. `session-owner.ts`: the rule in `shape.md` (green), refactor. Every B394 and B442 test stays as it is
- [ ] 4. `standards/web/app.md`: which token a 401 is compared with, one line
- [ ] 5. `code-reviewer`, `spec-verifier`, `security-reviewer`, `pnpm verify` green, retro done, PR ready
