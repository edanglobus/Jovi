# Standards for this spec

- Database: `standards/database/*` (migrations append only, replace a function whole, security
  definer doors granted to no one, `search_path = ''`), `supabase/AGENTS.md`
- Security: `standards/security/permissions.md` (actions, not roles: `team.manage`)
- Tests: `standards/testing/tdd.md`, `test-types.md`, `permission-matrix.md`
