# Standards that apply

- `global/config.md`: plans are data behind one check. B677 adds "a new integration says free or paid"
- `api/modules.md`: `billing` owns its tables; `jobs`, `identity` and `messaging` ask through its door
- `api/integrations.md`: the check runs before the port, never inside the adapter or around the call
- `security/permissions.md`, `security/input-and-data.md`: live check in the database, 404 for others
- `database/rls.md`, `audit-and-delete.md`, `migrations.md`: counters excluded by name, history append-only
- `api/http-contract.md`, `global/errors.md`
- `testing/tdd.md`, `testing/permission-matrix.md`: two connections for the counting tests
