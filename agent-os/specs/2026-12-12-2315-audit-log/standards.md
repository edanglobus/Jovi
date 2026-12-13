# Standards for this spec

- `database/audit-and-delete`: triggers on every business table, append-only in the DB
- `database/rls`: RLS on every table; the log has no read policy yet
- `database/migrations`: one schema (`audit`), new file only
- `database/money-and-time`: `timestamptz` in UTC
- `api/integrations`, `api/modules`: a port with a fake; `platform/` knows no business rules
- `testing/tdd`: one assertion per acceptance line, same words, seen failing first
- `global/naming`, `global/comments`: simple words, short comments that say why
