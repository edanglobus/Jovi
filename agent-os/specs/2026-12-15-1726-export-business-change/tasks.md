# Tasks: Export keeps running on a business change (B217)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-15
(Every line traces to product spec F12 "download on web", the B211, B106 and B213 specs'
one-run-at-a-time and banner lines, and the decision recorded in `shape.md` as "Decision
(autopilot default, reversible)".)

- [x] 1. Save spec documentation
- [x] 2. Failing tests (red): `pages/archive-page.dom.test.tsx` (A -> B while exporting, back to
      A), `pages/insights-page.dom.test.tsx` (same on This month); B211, B106, B213 tests stay
- [x] 3. `hooks/use-export.ts`: runs keyed per business and read with `useMutationState`, so
      "running" survives a business change and a remount; runs that ended before the business
      came into view are hidden (`view.hidden`)
- [x] 4. `pnpm verify` green, reviewers (code-reviewer, spec-verifier), retro (learnings in the PR
      body), PR ready
