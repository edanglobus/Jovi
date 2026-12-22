# Migrations

- SQL files in `supabase/migrations/`, named by `supabase migration new <name>`
- A merged migration is never edited (hook blocks it). Write a new one
- One Postgres schema per module (`jobs`, `ledger`...). Tables only in their module's schema
- Every business table: `id uuid primary key default platform.uuid_v7()` (B184, never
  `gen_random_uuid()`), `business_id uuid not null`, `created_at`, `updated_at`,
  `deleted_at` (soft delete), RLS enabled. Exception: child lines replaced whole while their
  parent is a draft and frozen after (`jobs.job_parts`, `jobs.estimate_lines`,
  `documents.invoice_lines`) skip `deleted_at`;
  the spec's shape says why
- No `DROP` or destructive change without an explicit note in the PR. Expand, migrate, then contract
- A migration must work with the version already running: a deploy migrates first and keeps the old
  version when the new one fails its test (B382). So drop or rename only in a later release, after
  no running code uses it
- Real databases get migrations only through CI, never from a laptop
- Indexes on existing tables go in their own migration, `create index if not exists`, never next
  to functions. Not `concurrently`: `supabase db push` runs each file as one implicit
  transaction (pgx batch), where Postgres refuses it. Fine while tables are pilot size; a big
  table needs an ADR for an out-of-band concurrent build
- A check or foreign key on an existing table is added named and `not valid`, then `validate
  constraint` in its own later migration (each file is one transaction, so a scan in the same
  file holds the add's lock). Never an inline column check on an existing table
- Each table with `business_id` has an index that starts with it, and each foreign key has an
  index whose first columns are the key's. A partial index counts only on `deleted_at is null`.
  CI checks both from the catalog (`supabase/tests/schema_rules.sql`, B176); no allow-list
- No plain non-unique index may be a leading prefix (same columns, order, sort) of another plain
  index on its table: it costs writes and serves no read (check 4 in `schema_rules.sql`, B206).
  Partial twins are judged by hand in the spec: keep one when a read relies on its condition
- Hot queries keep their index: `supabase/tests/hot_query_plans.sql` names the index each one
  must read through. A new hot query joins it in its own spec
- Use the `db-migration` skill
