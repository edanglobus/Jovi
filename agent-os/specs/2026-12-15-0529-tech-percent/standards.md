# Standards for this spec

- `api/http-contract`: contract first, PUT for the split settings doc, 404 not 403 across businesses
- `api/modules`: identity module layout, use case behind a port, no other module touched
- `database/rls`, `database/migrations`: definer functions granted to `jovi_api` only, no direct update
- `database/audit-and-delete`: the existing audit trigger logs the change; soft deleted rows are 404
- `database/money-and-time`: percents whole 0-100; the ledger stays append-only and untouched
- `security/permissions`, `testing/permission-matrix`: `team.manage` and `business.manage`, owner only
- `global/errors`, `global/naming`, `testing/tdd`
