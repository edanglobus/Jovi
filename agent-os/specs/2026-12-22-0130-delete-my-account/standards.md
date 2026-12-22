# Standards for this spec

- API: `standards/api/http-contract.md` (contract first, `signed_in` + `noBusinessCheck` for the
  caller's own records, POST for a final action), `standards/api/modules.md` (identity reads
  the ledger and jobs through definer doors)
- Database: `standards/database/rls.md` (definer, `search_path = ''`, doors granted to no one),
  `standards/database/audit-and-delete.md` (soft delete, append-only ledger and audit, ids
  only), `standards/database/migrations.md` (new file, `create or replace`)
- Money: `standards/database/money-and-time.md` (integer cents, Money direction)
- Security: `standards/security/permissions.md`, `standards/security/input-and-data.md`
- Tests: `standards/testing/tdd.md`, `test-types.md`, `permission-matrix.md`
- Naming: `standards/global/naming.md`, glossary ("Delete my account", "Removed person")
