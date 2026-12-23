# Tasks: The phone reads an offer again after an old token (B513)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-23

- [x] 1. Save spec documentation
- [x] 2. Failing tests from `acceptance.md` (red). Lines that hold today (an answer's ordinary 404) are guards
- [x] 3. `offer-press.ts`: share the refresh and second try with the read, add the 404 rule; `hooks/use-offer.ts` reads through it and does not retry a gone code (green), refactor
- [x] 4. `apps/mobile/AGENTS.md`: the B395 line also covers the read and the 404
- [ ] 5. `code-reviewer`, `spec-verifier`, `security-reviewer`, `pnpm verify` green, retro done, PR ready
