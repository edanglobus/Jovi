# Standards for this spec

- Database: `standards/database/migrations.md` (index in its own file, key named and `not valid`
  then validated in its own file, an index per foreign key), `rls.md`, `audit-and-delete.md`
  (orphan delete goes through the audit trigger), ADR 0014 (API database role)
- Security: `standards/security/permissions.md` (live `job.create` check in definer functions)
- Tests: `standards/testing/tdd.md`, `test-types.md`, `permission-matrix.md`;
  `supabase/AGENTS.md` (pgTAP, one assertion per acceptance line, act as `jovi_api`)
