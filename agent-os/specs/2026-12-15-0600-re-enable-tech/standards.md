# Standards for this spec

- `api/http-contract`: contract first, action as POST sub-resource verb, 404 not 403 across businesses
- `api/modules`: identity module layout, use case behind a port, no other module touched
- `database/rls`, `database/migrations`: definer functions granted to `jovi_api` only, new migration replaces the function (never edit the merged one)
- `database/audit-and-delete`: the existing audit trigger logs `active`; removed rows are 404
- `security/permissions`, `testing/permission-matrix`: check actions (`team.manage`, `business.manage`), never role names
- `global/errors`, `global/naming`, `testing/tdd`
