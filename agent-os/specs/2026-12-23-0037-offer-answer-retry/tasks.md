# Tasks: An offer answer tries again after a 403 (B395)

Status: approved
Spec approved by: Edan (V0 acceptance and backlog B395, derived by autopilot) on 2026-12-23

- [x] 1. Save spec documentation
- [x] 2. Failing tests from `acceptance.md` (red). Lines that hold today (no retry on other answers, `42501` logged) are guards
- [x] 3. `offer-press.ts`: the retry; `hooks/use-offer.ts` passes in refresh, person and clock (green), refactor
- [x] 4. `platform/http/errors.ts`: the code shape (green)
- [x] 5. `standards/global/errors.md`: `causeCode` takes only code-shaped values, one line
- [ ] 6. `code-reviewer`, `spec-verifier`, `security-reviewer`, `pnpm verify` green, retro done, PR ready
