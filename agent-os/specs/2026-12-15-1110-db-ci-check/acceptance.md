# Acceptance: DB index and RLS check in CI (B176)

Each line becomes one test with the same words. Tests are written before code.

## Schema rules (pgTAP, `supabase/tests/schema_rules.sql`)

- [x] Given every migration applied, when the check reads the catalog, then each table with a `business_id` column has an index that starts with `business_id`
- [x] Given every migration applied, when the check reads the catalog, then each foreign key has an index whose first columns are the key's columns
- [x] Given every migration applied, when the check reads the catalog, then no RLS policy calls `auth.uid()`, `auth.jwt()`, `platform.current_user_id()`, `platform.my_business_ids()` or `platform.my_business_ids_with()` outside a `select`
- [x] Given a table with `business_id` and no index that starts with it, when the business_id check runs on it, then it names that table (the check is proven on a temporary bad table inside the test)
- [x] Given a foreign key with no index, when the foreign key check runs on it, then it names that table and columns
- [x] Given an index that is partial on anything but `deleted_at is null`, when the checks run, then it does not count
- [x] Given a policy using `auth.uid()` without `select`, when the RLS check runs on it, then it names that table and policy

## Hot queries (pgTAP, `supabase/tests/hot_query_plans.sql`, seeded 20 businesses x 500 rows)

- [x] Given seeded jobs, when the owner board query is planned, then it reads `jobs.jobs` through an index, with no Seq Scan
- [x] Given seeded jobs, when the tech jobs query is planned, then it reads `jobs.jobs` through an index, with no Seq Scan
- [x] Given seeded ledger entries, when the tech balance query is planned, then it reads `ledger.entries` through an index, with no Seq Scan
- [x] Given seeded notifications, when the inbox query is planned, then it reads `messaging.notifications` through an index, with no Seq Scan

## Fix migration (`20261215111000_fk_indexes.sql`)

- [x] Given today's schema, when the fix migration runs, then the three schema rules pass

## Permissions

- No route, table, policy or grant changes: the checks only read the catalog, and the seed rolls
  back. `business_isolation.sql` keeps passing unchanged

## Out of scope

- Dropping indexes the new ones make redundant (expand first, contract later)
- Checking `platform.can()` per row in policies (the standard already limits it to small tables)
- Checking queries inside `security definer` functions automatically (only the named list above)
- Plan checks at 1,000-user size or real latency: B180 load test
- Building indexes `concurrently` (pilot-size tables; `standards/database/migrations.md`)
- An allow-list of tables or keys that skip a rule
