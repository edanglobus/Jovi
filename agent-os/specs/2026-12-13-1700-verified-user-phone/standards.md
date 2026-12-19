# Standards for this spec

- `database/migrations`: new migration, never edit a merged one
- `database/rls.md`: security definer only with `search_path = ''`, execute revoked from app roles
- `database/audit-and-delete`: soft delete with `deleted_at`; removed rows keep their values
- `security/input-and-data`: never trust a phone the person did not verify
- `testing/tdd`: one assertion per acceptance line, same words, seen failing first
