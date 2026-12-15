# Shape: DB index and RLS check in CI (B176)

## Scope

At 1,000 users (`agent-os/product/scale-1000.md`) a missing index or an RLS call that runs once
per row turns a fast screen slow. Today nothing stops a migration from adding one. This item adds
pgTAP tests that read the Postgres catalog and fail CI when a rule breaks, plus a few plan checks
on seeded data. The tests run in the existing CI job `db` (`scripts/db-test.sh` runs every file
in `supabase/tests/`), so `ci.yml` does not change.

Source rules: `reference/product-spec.md` 8 ("composite indexes start with `business_id`; in RLS
wrap the auth function in `select` so it runs once, not per row"), `reference/infrastructure.md`
(the same two gaps), and backlog row B176 (foreign key indexes, hot queries).

## Which tables

Every ordinary or partitioned table in an app schema: every schema except `pg_catalog`,
`information_schema`, `pg_toast`, `auth`, `storage`, `cron`, `extensions` and `public` (Supabase
or stub owned). A new module schema is checked without any change to the test.

## Check 1: `business_id` first (`supabase/tests/schema_rules.sql`)

Each table with a `business_id` column has at least one index whose first column is
`business_id`. The index counts when it is not partial, or its only condition is
`deleted_at IS NULL` (rows are soft-deleted and every read hides them, so that index serves the
reads).

## Check 2: each foreign key has an index (same file)

Each foreign key has an index whose first N columns are exactly the key's N columns, in any order
(same partial rule as check 1). Covers composite keys like `(business_id, job_id)`.

## Check 3: RLS wraps the caller functions in `select` (same file)

No policy (`pg_policies`, `using` or `with check`, any schema bar `cron`) calls `auth.uid()`,
`auth.jwt()`, `platform.current_user_id()`, `platform.my_business_ids()` or
`platform.my_business_ids_with(...)` outside a `(select ...)`. These take no row value, so wrapped
they run once per query. `platform.can(business_id, key)` takes the row and is not checked
(`standards/database/rls.md` already says: big tables use `my_business_ids_with`).

Each check is one pgTAP `is(array(...), '{}')`, so a failure lists every offender
(`schema.table: column(s)` or `schema.table: policy`) in the CI log.

## Check 4: hot queries use an index (`supabase/tests/hot_query_plans.sql`)

A short named list. The test seeds 20 businesses, each with 5 techs and 500 jobs, 500 ledger
entries and 500 notifications (10,000 rows per table; about 1.5 years of one business per
`reference/infrastructure.md`), inserted with `session_replication_role = replica` so triggers
and keys don't slow it (precedent: `business_isolation.sql`), then `analyze`. For each query it
runs `explain (format json)` as the table owner (the shape a `security definer` function runs) and
checks the plan reads the table through an index and has no `Seq Scan` on it. Tried on today's
schema during the spec: all four already use an index (`jobs_business_open`,
`jobs_business_tech_start`, `entries_business_tech`, `notifications_user_newest`), so they guard
against losing one. Each test names its index and wants only that one read: `jobs.jobs` and
`ledger.entries` have other indexes that start with `business_id`, so "any index" still passed
with the query's own index dropped (found in build; each drop now fails its test):

| Name         | Query (one business, one person)                                                                                                             |
| ------------ | -------------------------------------------------------------------------------------------------------------------------------------------- |
| owner board  | `jobs.jobs` where `business_id = B and deleted_at is null and status not in ('done','canceled')`                                             |
| tech jobs    | `jobs.jobs` where `business_id = B and tech_id = T and deleted_at is null` order by `jobs.job_start(scheduled_at, created_at) desc` limit 50 |
| tech balance | `ledger.entries` where `business_id = B and tech_id = T`                                                                                     |
| inbox        | `messaging.notifications` where `user_id = U` order by `created_at desc, id desc` limit 50                                                   |

A new hot query joins this list in its own spec. All seeded rows roll back with the test.

## Today's schema fails checks 1 and 2

Measured on `pre-develop` at bbf235d (all migrations applied): check 3 passes (22 policies, all
wrapped). Check 1 fails on 4 tables, check 2 on 28 foreign keys. Fix migration
`20261215111000_fk_indexes.sql`, indexes only (`create index if not exists`, not `concurrently`,
per `standards/database/migrations.md`), 26 indexes (28 after B69 merged during the build):

| Table                       | New indexes                                                                                            |
| --------------------------- | ------------------------------------------------------------------------------------------------------ |
| `identity.role_permissions` | `(permission_key)`                                                                                     |
| `identity.memberships`      | `(business_id, role_id)`                                                                               |
| `identity.invites`          | `(business_id)`, `(invited_by)`, `(used_by)`                                                           |
| `jobs.jobs`                 | `(business_id, customer_id)`, `(business_id, job_type_id)`, `(tech_id)`, `(created_by)`, `(closed_by)` |
| `jobs.job_events`           | `(user_id)`                                                                                            |
| `dispatch.job_offers`       | `(business_id, job_id)`, `(tech_id)`, `(sent_by)`                                                      |
| `dispatch.availability`     | `(tech_id)`                                                                                            |
| `ledger.entries`            | `(business_id, job_id)`, `(tech_id)`, `(created_by)`                                                   |
| `ledger.settlements`        | `(tech_id)`, `(closed_by)`                                                                             |
| `ledger.settlement_entries` | `(business_id, entry_id)`, `(business_id, settlement_id)`                                              |
| `ledger.fix_requests`       | `(business_id, job_id)`, `(answered_entry_id)` (B69 merged during the build)                           |
| `messaging.notifications`   | `(business_id, job_id)`                                                                                |
| `messaging.settings`        | `(user_id)`                                                                                            |
| `messaging.quiet_hours`     | `(user_id)`                                                                                            |
| `platform.idempotency_keys` | `(user_id)`                                                                                            |

The build re-runs the checks after the migration; if the list differs (a PR merged in between),
the migration follows the checks. No index is dropped (some old single-column ones become
redundant; dropping is a later contract step).

## Routes

No route added or changed. No table or column added.

## Decisions

- pgTAP tests, not a new script: they already run in CI job `db` and locally with
  `pnpm test:db`/`scripts/db-test.sh`, and they fail with a readable list
- No allow-list. A table that truly needs no index changes this spec first
- Open PRs that add tables are checked when they next run CI on top of this: #256
  (`jobs.saved_filters.user_id` has no index starting with it) will need one index line
