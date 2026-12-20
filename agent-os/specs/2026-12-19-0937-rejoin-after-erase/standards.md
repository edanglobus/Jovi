# Standards for this spec

- Database: `standards/database/migrations.md` (new files only; index or key on an existing
  table in its own migration; destructive change noted in the PR: the old key is dropped, no
  row), `audit-and-delete.md` (ADR 0011, append-only signal-like table), `rls.md` (definers,
  `search_path = ''`, grants unchanged), `supabase/AGENTS.md`
- Security: `standards/security/permissions.md` (live `platform.can` stays first in
  `erase_member`)
- Tests: `standards/testing/tdd.md`, `test-types.md` (pgTAP)
- Words: `standards/global/naming.md`, `agent-os/product/glossary.md` ("Removed person")
