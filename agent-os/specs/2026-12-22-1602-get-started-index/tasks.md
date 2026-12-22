# Tasks: Get started read speed (B358)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-22

Traces: backlog B358 row (index `audit.log (business_id, table_name)` before B330), B329 shape
"Audit probes: revisit before B330". No product decision needed.

- [x] 1. Save spec documentation
- [x] 2. Red: seed `audit.log` in `hot_query_plans.sql`, two plan checks naming `log_business_table`
- [x] 3. Migration `20261222160200_audit_log_table_index.sql`: the index
- [x] 4. Migration `20261222160210_get_started_read_table.sql`: `table_name` filter in `identity.get_started_signals`
- [x] 5. `get_started.sql` and API get started tests pass unchanged; `pnpm verify` green, reviews, retro, PR ready
