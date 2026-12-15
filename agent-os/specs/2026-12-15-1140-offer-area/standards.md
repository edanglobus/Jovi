# Standards for this spec

- API: `standards/api/http-contract.md` (personal data in a POST body, out of URLs),
  `standards/api/modules.md`, `standards/global/errors.md`, `standards/global/logging.md` (no
  lat, lng or address in logs)
- Integrations: `standards/api/integrations.md` (port and fake), ADR 0019
- Database: `standards/database/rls.md`, `migrations.md` (new migration, new table only),
  `audit-and-delete.md` (personal columns, customer erase)
- Security: `standards/security/input-and-data.md`, `permissions.md`
- Mobile: `apps/mobile/AGENTS.md`, `standards/mobile/features.md`, `ui-and-design.md`, `standards/global/naming.md` (text through `t()`), the
  autopilot "UI built for change" rule (thin screen, logic in `offer.ts` and the hook)
- Tests: `standards/testing/tdd.md`, `standards/testing/permission-matrix.md`
