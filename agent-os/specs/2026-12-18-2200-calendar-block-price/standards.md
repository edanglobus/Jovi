# Standards for this spec

- Web: `standards/web/app.md` (thin components, logic in plain `.ts`, `t()`, typed client)
- API: `standards/api/http-contract.md` (additive answer change, `pnpm contract`)
- Database: `standards/database/migrations.md` (`create or replace`, never edit a merged migration)
- Security: `standards/security/permissions.md` (`job.view_all` checked live; no customer data)
- Money: integer cents, `formatMoney` from `@jovi/shared`
- Tests: `standards/testing/tdd.md`, `test-types.md`
- Naming: `standards/global/naming.md`, `agent-os/product/glossary.md`
