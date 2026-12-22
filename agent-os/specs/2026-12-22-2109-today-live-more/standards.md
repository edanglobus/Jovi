# Standards

- `database/migrations.md`, `supabase/AGENTS.md`: a merged migration is never edited; Realtime
  publishes only the signal row, never a table with personal columns (ADR 0011)
- `security/permissions.md`: who receives the signal is checked live by action, not by role
- `testing/tdd.md`, `testing/test-types.md`: triggers and RLS in pgTAP; deadlocks need two
  connections, so they are API db tests with the gate helpers
