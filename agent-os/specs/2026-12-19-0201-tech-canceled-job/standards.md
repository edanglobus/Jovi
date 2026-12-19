# Standards for this spec

- API: `standards/api/http-contract.md` (contract first, 404 not 403 for others' rows),
  `apps/api/AGENTS.md`, `standards/api/modules.md` (ports, one door `index.ts`)
- Database: `supabase/AGENTS.md`, `standards/database/rls.md`, `migrations.md` (definer function, `search_path = ''`,
  grants only to `jovi_api`, `business_isolation.sql` definer list)
- Mobile: `apps/mobile/AGENTS.md`, `standards/mobile/features.md` (logic in `canceled.ts`,
  thin hooks), `components.md`, `ui-and-design.md` (tokens, 44 pt targets, screen reader labels)
- Text: `standards/global/constants-and-text.md` (every word through `t()`), `naming.md`,
  `comments.md`
- Errors and logs: `standards/global/errors.md`, `logging.md` (no cancel reason in logs)
- Security: `standards/security/permissions.md`, ADR 0011 (cancel reason is personal), 8.6
- Tests: `standards/testing/tdd.md`, `permission-matrix.md`
- Earlier specs: `../2026-12-15-1700-cancel-taken-job/`, `../2026-12-14-1520-tech-job-screens/`,
  `../2026-12-15-0552-erase-cancel-reason/`
