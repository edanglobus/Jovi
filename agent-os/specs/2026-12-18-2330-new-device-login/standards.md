# Standards for this spec

- Database: `standards/database/migrations.md` (additive column, named check `not valid` then
  validate in its own file), `rls.md` (definer function granted to `jovi_api` only, ADR 0014),
  `audit-and-delete.md` (append-only log)
- Security: `standards/security/input-and-data.md` (no raw device id, no personal data in a push)
- API: `standards/api/http-contract.md` (contract first), `modules.md`, `global/errors.md`
- Mobile: `standards/global/constants-and-text.md` (one i18n key)
- Tests: `standards/testing/tdd.md`, `test-types.md`
- Earlier specs: `../2026-12-18-1645-login-events-log/`, `../2026-12-14-0900-notifications/`,
  `../2026-12-18-2115-offer-canceled-switch/`
