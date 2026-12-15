# Shape: Customer save tests (B60)

## Scope

Tests only, from two B09 review findings (PR #44):

1. `customers.save_for_job` adds 1 to `job_count` on every call, so a retried create job must not
   call it again. B10's `jobs.create_job` answers `existing` for the caller's own job id and
   changes nothing; today only the answer's `job_count` is checked (`create_job.sql`). These
   tests read the table and the audit log, so a retry that counts twice or rewrites the customer
   fails.
2. ADR 0011 says personal columns are logged as `"changed"`. Only the customer insert is checked
   today (`customers.sql`). These tests check an update of name and last address: the column
   names are listed, the values are never kept, and `job_count` keeps before and after.

All lines are pgTAP in a new file `supabase/tests/customer_save.sql`, calling `jobs.create_job`
as the API role (`jovi_api`) with the caller's claims, like `create_job.sql`.

## Routes

None. No contract change.

## Database

No migration expected. If a test shows a real bug in `customers.save_for_job` or the audit
trigger, the fix is a new migration (`create or replace`), in scope. A fix that needs
`jobs.create_job` or `apps/api/src/modules/jobs` is out of scope here (open PR #143 owns jobs):
report it and leave the test red only with Edan's say.

## Decisions (autopilot, small and reversible)

- **Retry** = the same job id sent again by the same caller in the same business (B10 rule). A
  retry with a different name or address is still a retry: nothing changes
- **Counted once** is checked in three places: the table's `job_count`, the answer, and the audit
  log (one customer insert, no customer update)
- Two sends at the same moment can't be shown in pgTAP (one session, see learnings B13); the
  advisory lock in `create_job` covers it and is out of scope here

## Sources

- `reference/v0-acceptance.md`: F1 (past job count), F15 (a retried send counts exactly once),
  audit log line (personal fields named, marker "changed", amounts keep before and after)
- `reference/product-spec.md`: idempotency key per action (offline queue), 8.6 audit log
- ADR 0011, B09 reviews on PR #44
