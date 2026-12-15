# Tasks: This month resets on business change (B212)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-15
(Restores B106's approved business-change reset under B189's URL month; Compare and History are out of scope.)

- [x] 1. Save spec documentation
- [ ] 2. Failing tests (red) in `apps/web/src/features/insights/pages/insights-page.dom.test.tsx`, a `describe("insights page business change")` block. The business change must happen **without remounting** the page (today `open()` remounts with a new key, which loses the "last business" the hook holds): give the auth fake a small store (`useSyncExternalStore`) or render the same router again without a new key, and read the URL from `router.state.location`
- [ ] 3. `apps/web/src/features/insights/hooks/use-insights.ts`: on business change, a month in the URL counts as none for the new business, and an effect navigates to `/insights` with `search: {}` and `replace: true`; the first render keeps the URL's month
- [ ] 4. Docs: `apps/web/AGENTS.md` insights line (a business change clears `month`)
- [ ] 5. `pnpm verify` green, reviewers (code-reviewer, spec-verifier, security-reviewer), retro, PR ready
