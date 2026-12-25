# Standards that apply

- `api/http-contract.md`: contract first, also for the pages
- `api/modules.md`: links live in `dispatch`, people in `identity`, close in `jobs`, split in `ledger`; each through its door
- `security/input-and-data.md`, `security/permissions.md`: no script, rate cap, 404 for another business
- `database/rls.md`, `audit-and-delete.md`, `money-and-time.md`, `migrations.md`
- `global/reuse.md`: one send form per app, `inviteAppUrl` and `whatsAppUrl` from `@jovi/shared`, the same accept, status, close and split doors as the app
- `global/constants-and-text.md`: words through i18n in the apps
- `testing/tdd.md`, `testing/permission-matrix.md`
