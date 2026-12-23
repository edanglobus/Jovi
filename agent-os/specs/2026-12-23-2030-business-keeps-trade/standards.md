# Standards that apply

- `api/http-contract.md`: optional fields only, `reads` for a value an older app does not know, 404 for another business
- `api/modules.md`: analytics reads identity only through its door
- `database/migrations.md`: works with the running version, check `not valid` then validated in its own file
- `database/audit-and-delete.md`: `audit.columns` rows; `rls.md`: no new grant on the table
- `security/permissions.md`: `business.manage`, checked live
- `web/app.md`, `mobile/features.md`: the API decides, the screens draw
- `global/encapsulation.md`, `naming.md`, `comments.md`, `testing/tdd.md`, `permission-matrix.md`
