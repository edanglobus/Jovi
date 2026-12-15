# Migrations

- SQL files in `supabase/migrations/`, named by `supabase migration new <name>`
- A merged migration is never edited (hook blocks it). Write a new one
- One Postgres schema per module (`jobs`, `ledger`...). Tables only in their module's schema
- Every business table: `id uuid`, `business_id uuid not null`, `created_at`, `updated_at`,
  `deleted_at` (soft delete), RLS enabled
- No `DROP` or destructive change without an explicit note in the PR. Expand, migrate, then contract
- Real databases get migrations only through CI, never from a laptop
- Indexes on existing tables go in their own migration, `create index if not exists`, never next
  to functions. Not `concurrently`: `supabase db push` runs each file as one implicit
  transaction (pgx batch), where Postgres refuses it. Fine while tables are pilot size; a big
  table needs an ADR for an out-of-band concurrent build
- Use the `db-migration` skill
