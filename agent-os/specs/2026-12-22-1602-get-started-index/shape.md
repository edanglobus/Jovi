# Shape: Get started read speed (B358)

## Scope

`analytics.get_started` (B329) runs two `audit.log` probes on every read: `split_saved` in
`identity.get_started_signals` and `job_types_saved` in `jobs.get_started_signals`. Today both
read through `log_business_time (business_id, occurred_at desc)`, so a business that never saved
a split or a job type walks its whole log after signup. B330 calls this on every home load, so
make each probe read only its own table's rows first. No route, answer or behavior change.

Source: backlog B358 ("index `audit.log (business_id, table_name)` or a done flag ... before
B330"), B329 shape decision "Audit probes: revisit before B330".

## Decisions (autopilot, small and reversible)

- **Index, not a done flag**: an index keeps "steps come from data, never stored" (B329) and needs
  no new writes or backfill. `create index if not exists log_business_table on audit.log
  (business_id, table_name, occurred_at)`. `occurred_at` last, so `> businesses.created_at` is an
  index bound too. Not a prefix of any other index (schema rules check 4)
- **Probe filter**: `split_saved` filters by `action` only, which no index on `table_name` can use.
  Add `l.table_name in ('identity.businesses', 'identity.memberships')` (the two tables its `case`
  already names; same rows, since each action's table is its prefix). `create or replace` keeps
  the function's grants (none)
- **Migrations**: `20261222160200_audit_log_table_index.sql` (index only, per migrations standard)
  and `20261222160210_get_started_read_table.sql` (`identity.get_started_signals` replaced)
- **Proof**: two new checks in `supabase/tests/hot_query_plans.sql`, which already proves hot
  reads with EXPLAIN. Seed `audit.log` per business with many rows of other tables (jobs, ledger)
  so the old plan would walk them
