# Standards for B329

- `api/http-contract.md` (contract first, `business.manage` key, 404 for another business),
  `api/modules.md` (analytics reads other modules only through their definer doors)
- `database/migrations.md` (business table columns, uuid v7, index on `business_id`), `rls.md`,
  `audit-and-delete.md` (audit trigger, `audit.columns` rows)
- `security/permissions.md` (actions not roles, checked live), `input-and-data.md`
- `global/encapsulation.md`, `naming.md`, `comments.md`
- `testing/tdd.md`, `permission-matrix.md`, `test-types.md`; pgTAP in `supabase/tests`
