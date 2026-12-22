# Standards for this spec

- `standards/database/migrations.md`, `standards/database/rls.md` (RLS on, no policy, no grant),
  `standards/database/audit-and-delete.md` (signal-like append-only list, ADR 0011): add
  `identity.deleted_accounts` next to the other two lists
- `standards/security/permissions.md`, `standards/security/input-and-data.md` (no personal value
  in output or logs), `standards/security/secrets.md`
- `standards/global/reuse.md` (reuse `identity.erase_member_data`, one door for the identity
  steps of a delete), `standards/global/folder-structure.md`
- `standards/testing/tdd.md`, `standards/testing/permission-matrix.md`
- `supabase/AGENTS.md` (restore scripts, erase doors), `infra/README.md` (restore runbook)
