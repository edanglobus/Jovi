# Audit and Delete

- Soft delete with `deleted_at`. Restore window 30 days. Hard delete only by a scheduled job
- Audit log via Postgres triggers on every business table: who, what, when, before and after
- Audit log and ledger are append-only, enforced in the DB (grants + trigger), not only in code
- Business data must never be lost. When in doubt, keep it
