# Standards for this spec

- `database/migrations`: new migration, never edit a merged one
- `database/audit-and-delete`: soft delete with `deleted_at`, so uniqueness covers live rows only
- `testing/tdd`: one assertion per acceptance line, same words, seen failing first
