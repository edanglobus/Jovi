# Shape: Personal monthly goal for a tech (B159)

## Scope

F9, tech side, follow-up of B144 (`specs/2026-12-15-0019-tech-my-month`, which left the goal
ring out). A tech stores one personal monthly earnings goal per business. My month shows the
goal ring card from the approved design (`design/mobile/earnings/earnings-my-month-default.png`):
ring with % of goal, "Monthly goal", the goal in whole dollars, "About N more jobs to get there".

## Design check

- Approved: the goal ring card with a goal set, and the "Set goal" pill (top right)
- **Design missing (Edan)**: the screen or sheet behind "Set goal" (amount input, save, change,
  clear), the card or pill when no goal is set, the card when the goal is reached or passed. Not
  invented here. Until it exists the app builds no "Set goal" pill, hides the card with no goal,
  and on a reached goal shows the full ring and its % without the "more jobs" line

## Routes (contract first, `packages/shared/src/contract/analytics.ts`)

| Method | Path                 | Access      | Errors                                            |
| ------ | -------------------- | ----------- | ------------------------------------------------- |
| PUT    | `/v1/insights/goal`  | `signed_in` | 400 `validation_failed`, 404 `not_found` (member) |
| GET    | `/v1/insights/month` | `signed_in` | unchanged                                         |

- `setMonthlyGoal` (written in the spec commit, not yet in `analyticsRoutes`; `test-writer` adds
  it, runs `pnpm contract`, stages `openapi.yaml`): body `{ businessId, goalCents }`, `goalCents`
  integer 1..`MAX_MONTHLY_GOAL_CENTS` (100_000_000, $1,000,000, `constants/limits.ts`);
  answer `{ goalCents }`. Idempotent: PUT the same goal twice, same result
- `getMonthInsights`: add `goalCents: z.int().nullable()` to `myMonthSchema` ("the caller's goal
  in this business, null with none"). Written in the build commit with the repo that parses it
- Any active member may set their own goal (an action on their own data; no new permission key).
  An owner's answer has `myMonth` null, so their goal never shows. Nobody reads another's goal

## Database (new migration, new table)

- `analytics.monthly_goals`: `id`, `business_id` (identity.businesses), `user_id`
  (identity.users), both `on delete restrict`, `goal_cents bigint check (goal_cents between 1 and
  100000000)`, `created_at`, `updated_at` (`platform.set_updated_at()` trigger), unique
  (`business_id`, `user_id`), index on `user_id`. Audit trigger + `audit.columns` rows. RLS on:
  select own rows in `platform.my_business_ids()`; no write grant to `authenticated`
- No `deleted_at`: a goal is only set or overwritten, never deleted (no clear route in V0), and
  every change is in the audit log. Add soft delete with the "clear goal" design
- `analytics.set_monthly_goal(business uuid, goal_cents bigint) returns jsonb` (security
  definer): not a member -> `{outcome: not_found}`; else upsert on the unique key ->
  `{outcome: ok, goal_cents}`. Execute granted like `messaging.set_setting`
- `create or replace analytics.month_numbers`: `my_month` gets `goal_cents` (the caller's row,
  or null). Owner scope unchanged. Add both functions to `supabase/tests/business_isolation.sql`

## API (`apps/api/src/modules/analytics`)

- Port and repo: `setMonthlyGoal(caller, businessId, goalCents)`; month repo parses `goal_cents`
- Route `mountRoute(app, setMonthlyGoal, ...)` next to `getMonthInsights`; `not_found` -> 404

## App (`apps/mobile/src/features/insights`)

- `insights.ts` (same place B144 computes "vs last month", from the integers the API gives):
  `goalProgress(earningsCents, goalCents, averageEarningsCents)` -> `{ percent, ringFraction,
moreJobs }`. percent = earnings / goal, whole percent, half up, at least 0; ringFraction
  capped 0..1; moreJobs = ceil((goal - earnings) / average), null when reached or no average
- `GoalRing` card component (Views only, no new library; tokens from `@jovi/ui`), placed under
  the hero line as in the design. Text through `t()`: "Monthly goal", "About {n} more jobs to get
  there" (1 job: "About 1 more job to get there")

## Decisions (autopilot, small and reversible)

- One standing goal per tech per business (backlog: "stored per tech per business"); it shows on
  every month asked, past months too. Per-month goals are a later change (new column, additive)
- "About N more jobs" uses this month's average earnings per job (design: $540 left / $96.59 =
  5.6 -> 6), rounded up
- Route under `/v1/insights` (the caller's own goal, one per business), module `analytics`

## Out of scope

See acceptance.md. Product questions for `needs-edan`: the Set goal screen design, the no-goal
and goal-reached card designs; whether a goal should be per month instead of standing.

## Touches

`apps/mobile/src/features/insights`, `apps/mobile/src/i18n/en.ts` (insights keys),
`apps/api/src/modules/analytics`, `packages/shared/src/contract/analytics.ts`,
`packages/shared/src/constants/limits.ts`, new migration in `supabase/migrations` (new table
`analytics.monthly_goals`, function `analytics.set_monthly_goal`, `create or replace
analytics.month_numbers`), `supabase/tests` (new `monthly_goal.sql`, lines in
`business_isolation.sql`). No change to `jobs`, `customers`, `identity`, `messaging`, `dispatch`.
