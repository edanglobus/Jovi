# Standards for this spec

- API: `standards/api/http-contract.md` (contract first, `team.erase` access, 404 for another
  business, `no-store`), `standards/api/modules.md` (one door per module)
- Database: `standards/database/rls.md` (definer functions, `search_path = ''`, grants to `jovi_api`
  only, RLS, `business_id` first), `standards/database/migrations.md` (new file, no index on an
  existing table)
- Security: `standards/security/permissions.md` (actions, not roles: `team.erase`; checked again
  live in the definer)
- Web: `standards/web/app.md` (thin pages, logic in plain `.ts`, `t()`, tokens, typed client)
- Reuse and text: `standards/global/reuse.md` (`Table`, `Button` danger, `Dialog`, B282
  `EraseDialog`), `constants-and-text.md`
- Tests: `standards/testing/tdd.md`, `test-types.md`, `permission-matrix.md`
- Naming and comments: `standards/global/naming.md`, `comments.md`, `agent-os/product/glossary.md`
  ("Removed person", "Erase (member)")
