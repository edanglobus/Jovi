# Standards that apply

- `api/http-contract.md`: contract first, optional fields only, 404 for another business
- `database/migrations.md`: works with the running version, check `not valid` then validated in its own file
- `database/money-and-time.md`: basis points as a whole number, no float math; `audit-and-delete.md`: `audit.columns` row
- `database/rls.md`, `security/permissions.md`: no new grant on the table, `business.manage` checked live
- `global/reuse.md`: `basisPointsOfText`, `taxPercentText`, `EditableRow`, `RowForm`; `constants-and-text.md`, `naming.md`
- `web/app.md`: the API decides, the screens draw
- `testing/tdd.md`, `testing/permission-matrix.md` (Business settings row)
