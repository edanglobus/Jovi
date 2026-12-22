# Shape: Get started checklist API (B329)

## Scope

The owner's first-run checklist, as the API sees it: 5 steps, each done or not, read from the
business's own data (no step is ticked by hand), plus one Hide kept per business. The screens
(phone board card, web dashboard card, B330) come later and only show this answer.

Source: backlog B329 (Edan, 2026-12-22, roadmap "Release basics": get started checklist),
product-spec F18 (goal: a new owner sends the first job within 5 minutes; trade pack job types,
default split, invite techs, "Create your first job"), section 6 owner flow (setup, new job,
close, end of week settle-up), F4 close and F5 settle-up. Design:
`design/v4/v0-release/phone-get-started.png` (`294:732`) and `web-today-get-started.png`
(`308:3031`): 5 steps in this order, "2 of 5 done", progress bar, Hide (X on phone).

## Routes (new)

| Method | Path                   | Access            | Errors                                                            |
| ------ | ---------------------- | ----------------- | ----------------------------------------------------------------- |
| GET    | `/v1/get-started`      | `business.manage` | 400 `validation_failed`, 403 `permission_denied`, 404 `not_found` |
| POST   | `/v1/get-started/hide` | `business.manage` | same                                                              |

Contract (written in `packages/shared/src/contract/analytics.ts`, exported from `@jovi/shared`):
`getStartedStepKeys`, `getStartedSchema`, `getGetStarted` (query `businessId`), `hideGetStarted`
(body `{ businessId }`). Answer: `{ steps: [{ key, done }] x5, doneCount, allDone, hidden, show }`,
`show = !hidden && !allDone`. Not in `analyticsRoutes` yet: `test-writer` adds both with the red
tests and runs `pnpm contract`.

## Steps and their data

| Key                   | Done when (ever, in this business)                                                                                                                                                        |
| --------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `job_types_and_split` | after signup someone saved a job type (add, edit, archive, its tech percent) or a split (business default or a tech's percent): an `audit.log` row later than the business's `created_at` |
| `invite_tech`         | an invite was ever made (open, used, expired or replaced), or a tech is or was a member                                                                                                   |
| `create_job`          | a job was ever created (canceled or deleted ones count)                                                                                                                                   |
| `close_job`           | a job was ever closed as done (status `done` is final and jobs are only soft deleted, so it stays counted)                                                                                |
| `settle_up`           | a settlement was ever closed (`ledger.settlements`)                                                                                                                                       |

"Ever" on purpose: a done step never goes back to not done (deleting the only job keeps
`create_job` done), so the count only grows.

## Decisions (autopilot, small and reversible)

- **Module**: `analytics` owns it (reads other modules, decides nothing about them). Each owner
  module gets one narrow definer door that answers only booleans for one business:
  `identity.get_started_signals`, `jobs.get_started_signals`, `ledger.get_started_signals`.
  `analytics.get_started(business_id)` checks `business.manage` live, calls the doors and the
  hidden row, and answers the JSON. No table of another module is read directly. Identity code
  in `apps/api/src/modules/identity` is not changed (PR #618 works there)
- **Hidden flag**: new table `analytics.get_started` (one row per business: `id` uuid v7,
  `business_id` unique, `hidden_at`, `hidden_by`, `created_at`, `updated_at`, `deleted_at`), RLS
  on, no grants (definer only), audit trigger and `audit.columns` rows (none personal).
  `analytics.hide_get_started(business_id)` inserts it; hiding again keeps the first `hidden_at`
  and writes no audit row. No row means not hidden
- **Steps come from data, never stored**: nothing is ticked or cached; each GET reads them
- **Audit probes**: `job_types_and_split` reads `audit.log` by `(business_id, occurred_at)`
  (the existing index), fine for one owner read. Revisit (a narrower index or a stored flag)
  before B330 calls it on every home load; no new index now
- **Who**: `business.manage` (the owner today). A tech or dispatcher gets 403
- **Migrations**: `20261222132900_get_started.sql` (table) and `20261222132910_get_started_read.sql`
  (doors and functions). Open PRs had no migration on 2026-12-22 (checked #617-#622); newest on
  `pre-develop` is `20261221223000`. Check again before the build commit

## Touches

`packages/shared/src/contract/analytics.ts`, `packages/shared/src/index.ts`,
`apps/api/src/modules/analytics`, `apps/api/openapi.yaml`, `supabase/migrations` (new files),
`supabase/tests`; new table `analytics.get_started`; new functions
`analytics.get_started`, `analytics.hide_get_started`, `identity.get_started_signals`,
`jobs.get_started_signals`, `ledger.get_started_signals` (read only, no table of theirs changes).

## Out of scope

See `acceptance.md`.
