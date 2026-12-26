# Standards that apply

- `api/integrations.md`: the vendor's words stay in the adapter; the fake checks as the real one
- `api/modules.md`, `global/encapsulation.md`: messaging SQL asks identity's helper, never its tables
- `api/events.md`: safe to run twice, one key and one email
- `database/migrations.md`, `database/rls.md`: definer functions, revokes for every role
- `security/permissions.md`, `security/input-and-data.md`, `global/logging.md`: no address in a log, no header injection
- `global/constants-and-text.md`: the words
- `testing/tdd.md`, `testing/permission-matrix.md`
