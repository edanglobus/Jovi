# Standards for B854 to B857

- `api/modules.md`, `api/integrations.md`: rules in `domain/`, ExcelJS only behind the spreadsheet port
- `api/http-contract.md`: contract first, stable error codes, bounded inputs
- `db/migrations.md`, `db/tables.md`: expand only, checks not valid then validated, RLS on the new table
- `security/permissions.md`: `import.run` checked in the API and live in the database
- `global/constants-and-text.md`: words in `i18n/en.ts`; `testing/tdd.md`: one test per acceptance line
