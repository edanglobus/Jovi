# Standards for this spec

- `database/migrations`: new migration replaces `identity.disable_member`, never edit the merged one; reserved version `20261215103100`
- `database/rls`: definer function, `search_path = ''`, granted to `jovi_api` only; live RLS decides access, token claims never count
- `database/audit-and-delete`: removed rows and removed businesses do not count as active
- `security/permissions`, `testing/permission-matrix`: actions (`team.manage`, `business.manage`), never role names
- `api/http-contract`: contract description changed, `pnpm contract` regenerates `openapi.yaml`
- `testing/tdd`, `global/naming`
