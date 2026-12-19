# Standards for this spec

- Web: `standards/web/app.md` (thin pages, logic in plain `.ts`, `t()`, tokens, typed client);
  feature doors (`index.ts`), no import from `features/calendar` (B228 in flight)
- API: `standards/api/http-contract.md` (contract first, additive answer fields, errors listed)
- Database: `standards/database/*` (security definer, `search_path = ''`, grant to `jovi_api`
  only, a helper granted to no one, pgTAP test), `supabase/AGENTS.md`; new migration, never edit
  `20261218203000_job_detail.sql`
- Security: `standards/security/permissions.md` (actions, not roles: `job.view_all`,
  `customer.view`, `job.assign`; the web hides by action for display only); personal data:
  `gcTime` 0 for the detail, customer id only with `customer.view`
- Time: UTC in the API, business time zone and "N min ago" on screen
- Tests: `standards/testing/tdd.md`, `test-types.md`
- Naming and comments: `standards/global/naming.md`, `comments.md`, `agent-os/product/glossary.md`
