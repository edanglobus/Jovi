# Tasks: This month keeps the URL month when the first business id arrives (B216)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-15
(Every line traces to B212's approved behavior 3 "opening is not a change" and behaviors 1-2.)

- [x] 1. Save spec documentation
- [x] 2. Failing tests (red) in `apps/web/src/features/insights/pages/insights-page.dom.test.tsx`,
      inside `describe("insights page business change")`. Open with `auth.businesses = {}`, then
      `changeBusinesses({ [A]: OWNER })` (the store fake already tells the page without a remount)
- [x] 3. `apps/web/src/features/insights/hooks/use-insights.ts`: `shownBusiness` holds the last id
      that was not none; a change is a non-none id that differs from it
- [x] 4. Docs: the `apps/web/AGENTS.md` insights line if it names the reset rule
- [ ] 5. `pnpm verify` green, reviewers (code-reviewer, spec-verifier), retro, PR ready
