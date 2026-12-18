# Standards for this spec

- Web: `standards/web/app.md` (thin pages, logic in plain `.ts`, `t()`, tokens, typed client)
- API: `standards/api/http-contract.md` (contract first, `defineRoute`, errors listed)
- Database: `standards/database/*` (security definer, `search_path = ''`, grant to `jovi_api` only,
  pgTAP test), `supabase/AGENTS.md`
- Security: `standards/security/permissions.md` (actions, not roles: `job.view_all`,
  `customer.view`); personal data: `gcTime` 0 on the web, never the GPS point (ADR 0011)
- Time: UTC in the API, business time zone on screen
- Tests: `standards/testing/tdd.md`, `test-types.md`
- Naming and comments: `standards/global/naming.md`, `comments.md`, `agent-os/product/glossary.md`
