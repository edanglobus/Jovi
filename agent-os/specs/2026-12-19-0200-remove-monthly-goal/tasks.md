# Tasks: Remove the personal monthly goal (B236)

Status: approved
Spec approved by: Edan (issue #199 decision, derived by autopilot) on 2026-12-19

- [x] 1. Save spec documentation
- [x] 2. Tests (red): contract has no `/v1/insights/goal` and no `goalCents` in `myMonth`; route test PUT goal is 404; GET month has no `goalCents`; app has no goal ring card or keys. Delete B159's goal tests (contract, route, app)
- [x] 3. Contract: drop `setMonthlyGoal`, `goalCents`, `MAX_MONTHLY_GOAL_CENTS`; `pnpm contract`
- [x] 4. API: drop use case, port, repo and route; `month.repo.ts` stops reading `goal_cents`
- [x] 5. App: drop `goalProgress`, `goalCard`, `GoalRing`, styles, i18n keys
- [x] 6. `pnpm verify` green, code-reviewer and spec-verifier ran with no blockers, retro = PR `## Learnings`, PR ready
