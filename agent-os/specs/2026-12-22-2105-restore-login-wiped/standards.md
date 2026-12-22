# Standards for this spec

- `standards/database/migrations.md` (additive column, no rewrite), `rls.md` (no policy, no grant)
- `standards/database/audit-and-delete.md` (signal-like append-only list): add `login_wiped`
- `standards/global/reuse.md` (one rule for the live erase and the replay)
- `standards/security/permissions.md`, `input-and-data.md` (ids and counts only in output)
- `standards/testing/tdd.md`, `permission-matrix.md`
- `supabase/AGENTS.md` (erase doors), `infra/README.md` (restore runbook, backup image)
