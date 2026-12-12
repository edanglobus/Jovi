# Standards for this spec

- `database/rls`: RLS on every table, policy keyed by the token's `business_id`
- `database/migrations`: one schema per module, required columns, new files only
- `database/money-and-time`: `timestamptz` in UTC
- `database/audit-and-delete`: soft delete with `deleted_at` (audit trigger comes with B06)
- `testing/tdd`: one pgTAP assertion per acceptance line, same words, seen failing first
- `global/naming`, `global/comments`: simple words, short comments that say why
