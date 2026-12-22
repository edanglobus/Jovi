# Standards

- `database/`, `supabase/AGENTS.md`: Realtime publishes only the signal row, never a table with
  personal columns (ADR 0011); a merged migration is never edited
- `security/permissions.md`: who receives the signal is checked live by action, not by role
- `api/http-contract.md`: the text changes in the contract, then `pnpm contract`
- `testing/tdd.md`, `testing/test-types.md`: triggers and RLS are tested in pgTAP
