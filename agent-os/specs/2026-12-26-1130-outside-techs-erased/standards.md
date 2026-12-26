# Standards for this spec

- `standards/database/audit-and-delete.md`: 30-day window, a scheduled job, one erase for outside techs, append-only log and ledger
- `standards/database/migrations.md`: a key is added `not valid` and checked in a later file; its column has an index
- `standards/database/rls.md`: a function no role may run
- `standards/global/reuse.md`: the timer calls `identity.erase_outside_tech_data`, no second copy
- `standards/security/permissions.md`, `standards/testing/tdd.md`, `supabase/AGENTS.md` (pg_cron)
