# Shape: Remove the personal monthly goal (B236)

## Scope

Edan, issue #199 (2026-12-18): "no monthly goal is needed. Drop the goal feature: no Set goal
screen, hide the goal ring card. A follow-up row should remove or hide what B159 already built."
This removes what B159 (`specs/2026-12-15-0110-monthly-goal`) built in the app, the API and the
contract. The rest of My month (B144) and This month stay as they are.

## Routes (contract, `packages/shared/src/contract/analytics.ts`)

| Method | Path                 | Access      | Change                                        |
| ------ | -------------------- | ----------- | --------------------------------------------- |
| PUT    | `/v1/insights/goal`  | `signed_in` | Removed: not in `analyticsRoutes`, not served |
| GET    | `/v1/insights/month` | `signed_in` | `myMonth.goalCents` removed from the answer   |

- Drop `setMonthlyGoal` (contract, `analyticsRoutes`, `packages/shared/src/index.ts` export) and
  `MAX_MONTHLY_GOAL_CENTS` (`constants/limits.ts`, index export). `pnpm contract` drops the path
  from `apps/api/openapi.yaml`. A PUT to the old path gets the router's normal 404
- `myMonthSchema` loses `goalCents`. The phone app ships with the API from this repo, so no old
  client reads it (pilot, one business). Removing a field is done here, not with a deprecation

## API (`apps/api/src/modules/analytics`)

- Delete `application/set-monthly-goal.ts`, the `MonthlyGoalRepo` port, `createMonthlyGoalRepo`
  and the route in `insights.routes.ts`, plus their tests
- `month.repo.ts` stops reading `goal_cents` from `analytics.month_numbers` (the zod object
  strips the unused key)

## App (`apps/mobile/src/features/insights`)

- Remove `goalProgress`, `goalCard`, `GoalCard`, the `GoalRing` card in `MyMonth.tsx`, its styles
  and the `insights.monthlyGoal`, `insights.goalRingLabel`, `insights.goalRingWithJobs`, `insights.moreJobs` and
  `insights.oneMoreJob` i18n keys of the goal ring (`apps/mobile/src/i18n/en.ts`). No "Set goal" pill was
  ever built, so nothing else changes

## Database: left untouched (decision)

- `analytics.monthly_goals`, `analytics.set_monthly_goal` and the `goal_cents` key of
  `analytics.month_numbers` stay. Merged migrations are never edited, and dropping them needs a
  new migration that removes a table with data (audit rows point at it) for no user gain. Nothing
  in the API or app calls them after this item; they are dead but harmless and RLS-covered
- `supabase/tests/monthly_goal.sql`, `my_month.sql`, `business_isolation.sql` and
  `apps/api/src/platform/queue.db.test.ts` (uses `set_monthly_goal` as a sample write) still pass
  unchanged. A later cleanup may drop the table and function with an additive migration (it
  would also need `month_numbers` replaced and those tests moved); not in this item

## Docs

- B159 spec already carries the "Dropped by Edan" note. `design/mobile/earnings/README.md` still
  says "A goal ring makes progress obvious": left as is (design folder is Edan's; the design is
  not changed by this item). Note for Edan in the PR

## Touches

`apps/api/src/modules/analytics`, `apps/mobile/src/features/insights`, `apps/mobile/src/i18n/en.ts`
(insights goal keys), `packages/shared/src/contract/analytics.ts`,
`packages/shared/src/constants/limits.ts`; hot files `packages/shared/src/index.ts`,
`apps/api/openapi.yaml`. No table changes, no migration.
