# Acceptance: Remove the personal monthly goal (B236)

Source: Edan's decision in issue #199 (2026-12-18): no monthly goal, no Set goal screen, hide the
goal ring card, remove or hide what B159 built. Each line becomes one test with the same words.

## Contract

- [ ] Given the route list, when it is read, then no route has the path `/v1/insights/goal` and no `setMonthlyGoal` is exported from `@jovi/shared`
- [ ] Given a `myMonth` answer, when it is parsed, then it has no `goalCents` (a `goalCents` key is stripped and never required)

## API

- [ ] Given a tech of the business, when they `PUT /v1/insights/goal`, then the answer is 404 and nothing calls `analytics.set_monthly_goal`
- [ ] Given a tech whose `analytics.month_numbers` answer still has `goal_cents` 450000, when they `GET /v1/insights/month`, then the answer's `myMonth` has no `goalCents` and the rest of `myMonth` is unchanged

## App (My month)

- [ ] Given a tech's month, when My month shows, then no goal ring card shows and You earned, Best days and By job type show as before
- [ ] Given the app's text list, when it is read, then it has no goal ring keys (`insights.monthlyGoal`, `insights.goalRingLabel`, `insights.goalRingWithJobs`, `insights.moreJobs`, `insights.oneMoreJob`)

## Permissions

- [ ] Given an owner (analytics.view_all), when they ask a month, then `myMonth` is null as before (no change for owner or tech, business A vs B; B144 and B150 tests stay green)

## Database

- [ ] Given the existing pgTAP tests (`monthly_goal.sql`, `my_month.sql`, `business_isolation.sql`), when they run, then they still pass: no migration, table and function stay (see shape.md)

## Out of scope

- Dropping `analytics.monthly_goals`, `analytics.set_monthly_goal` or `goal_cents` in `analytics.month_numbers` (needs a new migration; later cleanup if Edan wants it)
- Changing `design/mobile/earnings` (Edan's folder; the "goal ring" line in its README is his to update)
- Any other My month or This month change
