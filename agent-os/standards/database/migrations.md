# Migrations

- SQL files in `supabase/migrations/`, named by `supabase migration new <name>`
- A merged migration is never edited (hook blocks it). Write a new one
- One Postgres schema per module (`jobs`, `ledger`...). Tables only in their module's schema
- Every business table: `id uuid`, `business_id uuid not null`, `created_at`, `updated_at`,
  `deleted_at` (soft delete), RLS enabled
- No `DROP` or destructive change without an explicit note in the PR. Expand, migrate, then contract
- Real databases get migrations only through CI, never from a laptop
- Use the `db-migration` skill
