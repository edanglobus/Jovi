# Standards for this spec

- `api/http-contract`: contract first; PUT for one split setting, GET read, 404 not 403 across businesses
- `api/modules`: jobs and ledger modules only, split order through `ledger/index.ts`
- `database/rls`, `database/migrations`: definer functions granted to `jovi_api` only, new
  migration name after the newest on `origin/pre-develop`, merged migrations never edited
- `database/audit-and-delete`: the existing `jobs.job_types` trigger logs the change; job type rows never deleted
- `database/money-and-time`: percents whole 0-100; closed jobs keep their percent; ledger append-only
- `security/permissions`, `testing/permission-matrix`: `team.manage` (owner), checked live in SQL
- `global/errors`, `global/naming`, `testing/tdd`
