---

name: db-migration
description: Use when adding or changing database tables, RLS policies, triggers or indexes in supabase/migrations.
---

# Database migration

1. `supabase migration new <short_name>` (never edit a migration that is on main)
2. Tables go in the module's schema. Required columns: `id uuid primary key default
   platform.uuid_v7()`, `business_id uuid not null`, `created_at`, `updated_at`, `deleted_at`
3. `alter table ... enable row level security` and policies keyed by
   `business_id = any ((select platform.my_business_ids())::uuid[])`, actions by
   `platform.can(business_id, key)` (the row's business, ADR 0010).
   Techs: only their own rows where the spec says so. Grant `authenticated` only `select`.
   New schema: `alter default privileges in schema <s> revoke execute on functions from public`
4. Add the audit trigger (`create trigger audit after insert or update or delete on <t> for each
   row execute function audit.capture_change()`; a pgTAP test fails without it). List every
   new column in `audit.columns` as personal (name, phone, address, email, notes about a person)
   or not, in a new migration (ADR 0011); a test fails on a missing one.
   Ledger-like tables: revoke update and delete
5. Money columns `bigint` ending in `_cents`. Times `timestamptz`
6. Destructive change (drop, rename, type change)? Expand -> migrate data -> contract, in separate
   PRs, and write it in the PR body
7. pgTAP tests in `supabase/tests/` proving the policies (tech A can't read tech B, business A
   can't read business B). Add fixture rows of business A and B for each new business table in
   `supabase/tests/business_isolation.sql`; it then checks the table's RLS, grants and isolation.
   Run `scripts/db-test.sh` (no Docker needed; see `supabase/AGENTS.md`). It includes
   `schema_rules.sql`: a new `business_id` column or foreign key needs an index that starts with
   it, and policies wrap caller functions in `(select ...)`. Add the index in the same PR.
   It checks the whole merged schema, so another PR's new table can turn it red: merge
   `origin/pre-develop` into your branch and rerun it before merging a PR that adds tables
8. Ask the `db-reviewer` subagent (schema, indexes, locks) and the `security-reviewer` subagent
   (RLS, grants) to review

Standards: @agent-os/standards/database/migrations.md @agent-os/standards/database/rls.md
@agent-os/standards/database/audit-and-delete.md
