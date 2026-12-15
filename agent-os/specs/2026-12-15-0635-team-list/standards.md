# Standards for this spec

- `api/http-contract`: contract first, GET lists with `businessId` query, actions as POST
  sub-resource verbs, 404 not 403 across businesses, unpaged small lists
- `api/modules`: identity module layout, use cases behind ports, no other module's code touched
- `database/rls`, `database/migrations`: definer functions granted to `jovi_api` only, listed in
  `business_isolation.sql`; cross-module door granted to no one; new migration only
- `database/audit-and-delete`: existing audit trigger on invites; removed rows are left out
- `security/permissions`, `testing/permission-matrix`: check `team.manage`, never role names
- `security/input-and-data`: the invite token is never stored or listed, only its hash
- `global/errors`, `global/naming`, `testing/tdd`
