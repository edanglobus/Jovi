# Tasks: Personal monthly goal for a tech (B159)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-15

- [x] 1. Save spec documentation; contract `setMonthlyGoal` and `MAX_MONTHLY_GOAL_CENTS`
- [ ] 2. Tests (red): pgTAP `monthly_goal.sql` (table, RLS, `set_monthly_goal`, `my_month.goal_cents`), route tests for PUT and `myMonth.goalCents`, app `insights.ts` `goalProgress`; add `setMonthlyGoal` to `analyticsRoutes`, `pnpm contract`
- [ ] 3. Contract: `goalCents` in `myMonthSchema` (build commit, with the repo)
- [ ] 4. Migration: `analytics.monthly_goals`, `analytics.set_monthly_goal`, `create or replace analytics.month_numbers` (green)
- [ ] 5. API: `modules/analytics` port, repo and route (green)
- [ ] 6. App: `features/insights` `GoalRing` card in `MyMonth`, i18n (green)
- [ ] 7. Docs, `pnpm verify`, reviewers, retro, PR ready
