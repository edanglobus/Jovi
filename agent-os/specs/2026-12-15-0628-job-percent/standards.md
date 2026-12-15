# Standards for this spec

- `api/http-contract`: contract first, PUT for the job's split setting, 404 not 403 across businesses
- `api/modules`: jobs and ledger modules only, ledger rules through `ledger/index.ts`
- `database/rls`, `database/migrations`: definer function granted to `jovi_api` only, no direct update
- `database/audit-and-delete`: the existing audit trigger logs the change; soft deleted jobs are 404
- `database/money-and-time`: percents whole 0-100; the ledger stays append-only
- `security/permissions`, `testing/permission-matrix`: `team.manage`, owner only
- `global/errors`, `global/naming`, `testing/tdd`
