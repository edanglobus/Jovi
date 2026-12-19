# Standards for this spec

- `standards/database/migrations.md`, `standards/database/rls.md` (RLS on, no policy, no grant),
  `standards/database/audit-and-delete.md` (signal-like table, append-only, ADR 0011)
- `standards/security/permissions.md`, `standards/security/input-and-data.md` (no personal value
  in output), `standards/security/secrets.md` (no url in argv or logs)
- `standards/global/reuse.md` (reuse `customers.erase` doors, `pgEnv`), `standards/global/folder-structure.md`
- `standards/testing/tdd.md`, `standards/testing/permission-matrix.md`
- `supabase/AGENTS.md` (restore scripts, roles), `infra/README.md` (restore test)
