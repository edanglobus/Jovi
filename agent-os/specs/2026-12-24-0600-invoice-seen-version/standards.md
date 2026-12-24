# Standards for B570

- `api/http-contract.md` (contract first, optional field on `/v1`, idempotent write)
- `database/migrations.md` (works with the running API), `rls.md` (definer function, grants),
  `money-and-time.md` (UTC)
- `security/permissions.md`, `security/input-and-data.md`, `global/errors.md`, `global/naming.md`
- `web/app.md`, `global/constants-and-text.md`
- `testing/tdd.md`, `permission-matrix.md`, `test-types.md`; pgTAP in `supabase/tests`
