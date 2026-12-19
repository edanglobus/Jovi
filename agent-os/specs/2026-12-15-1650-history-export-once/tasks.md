# Tasks: History export runs one at a time (B213)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-15
(Fix from the #301 AI review on the approved B211 design: every line traces to the B211 and B106
specs' one-run-at-a-time and banner lines and product spec F12. The business change during a
run is a new product call, Out of scope in `shape.md`.)

- [x] 1. Save spec documentation
- [ ] 2. Failing tests (red): `pages/archive-page.dom.test.tsx` (chip press while exporting),
      `pages/insights-page.dom.test.tsx` (month pick while exporting); B211 and B106 tests stay
- [ ] 3. `hooks/use-export.ts`: `reset()` skips a pending run; the last run counts only for the
      ask in view (business, from, to)
- [ ] 4. `pnpm verify` green, reviewers (code-reviewer, spec-verifier), retro, PR ready
