# Standards for this spec

- API: `standards/api/http-contract.md` (contract first, the field's describe, `no-store`),
  `standards/api/modules.md` (one door per module: identity reads the ledger through a definer)
- Database: `standards/database/rls.md` (definer, `search_path = ''`, door granted to no one),
  `standards/database/migrations.md` (new file, `create or replace`, no edit of a merged file)
- Money: integer cents (`Cents`), `formatMoney` from `@jovi/shared`, same direction as Money
- Security: `standards/security/permissions.md` (actions, not roles: `balance.view_all` checked
  live in the definer)
- Web: `standards/web/app.md` (logic in plain `.ts`, `t()` for every word)
- Reuse and text: `standards/global/reuse.md`, `constants-and-text.md`
- Tests: `standards/testing/tdd.md`, `test-types.md`, `permission-matrix.md`
- Naming: `standards/global/naming.md`, `agent-os/product/glossary.md` ("Settled", "Owes you",
  "You owe")
