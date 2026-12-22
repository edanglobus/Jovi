# Acceptance: Get started read speed (B358)

Each line becomes one test with the same words. Tests are written before code.

## Plans (`supabase/tests/hot_query_plans.sql`)

- [x] Given seeded audit log rows, when the `split_saved` probe of `identity.get_started_signals` is planned, then it reads `audit.log` only through `log_business_table`
- [x] Given seeded audit log rows, when the `job_types_saved` probe of `jobs.get_started_signals` is planned, then it reads `audit.log` only through `log_business_table`

## Same answers (`supabase/tests/get_started.sql`, unchanged)

- [x] Given the existing get started tests, when they run after the change, then every step answer is the same (no test edited)
- [x] Given a business default percent saved after signup, when get started is read, then `job_types_and_split` is done (still true with the new `table_name` filter)

## Permissions

- [x] Given the replaced `identity.get_started_signals`, when its grants are read, then no role can execute it (existing check in `get_started.sql` still passes)
- [x] Given business A's audit rows, when business B's probes run, then they never count A's rows (existing isolation tests still pass)

## Out of scope

- A stored done flag per step (B329 keeps steps read from data)
- Speed of the other step reads (invites, memberships, jobs, settlements): already read by
  `business_id` indexes
- The B330 cards
