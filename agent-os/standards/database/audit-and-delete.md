# Audit and Delete

- Soft delete with `deleted_at`. Restore window 30 days. Hard delete only by a scheduled job
- Audit log via Postgres triggers on every business table: who, what, when, before and after.
  Table `audit.log`, trigger function `audit.capture_change()`; `supabase/tests/audit_log.sql`
  fails when a table with `business_id` lacks it. Actions that change no row: `audit.record()`
  (API port `AuditLog` in `apps/api/src/platform/audit.ts`)
- Audit log and ledger are append-only, enforced in the DB (grants + trigger), not only in code
- Business data must never be lost. When in doubt, keep it
