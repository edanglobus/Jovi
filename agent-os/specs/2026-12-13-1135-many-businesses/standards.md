# Standards for this spec

- `database/rls`: RLS on every table, policies through `platform` helpers wrapped in `select`
- `database/migrations`: new migration, never edit a merged one
- `api/http-contract` and `testing/permission-matrix`: member without key 403, other business 404
- `testing/tdd`: one assertion per acceptance line, same words, seen failing first
