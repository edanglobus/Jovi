# Standards for this spec

- `api/http-contract`: contract first, PATCH answers the whole thing, 404 not 403 across businesses
- `api/modules`: identity module layout, use case behind a port
- `database/rls`, `database/migrations`: definer function granted to `jovi_api` only, no direct update
- `database/audit-and-delete`: audit trigger masks personal fields, soft deleted business is 404
- `database/money-and-time`: times UTC, grouped by the business time zone
- `global/errors`, `global/naming`, `testing/tdd`
