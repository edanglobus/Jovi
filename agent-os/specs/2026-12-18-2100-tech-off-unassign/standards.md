# Standards for this spec

- Database: `standards/database/*` (migrations append only, RLS, security definer doors granted
  to no one, `search_path = ''`), `supabase/AGENTS.md`
- Security: `standards/security/permissions.md` (actions, not roles: `team.manage`)
- Events and audit: job history through the status trigger (append only)
- Web: `standards/web/app.md` (every word through `t()`)
- Tests: `standards/testing/tdd.md`, `test-types.md`, `permission-matrix.md`
