# Standards for B235

- `api/http-contract.md`: contract first; one permission key per route (`analytics.view_all`, `export.run`) plus `assertCan`; 404 for a business you are not in, 403 for a missing action
- `database/money-and-time.md`: integer cents, months in the business time zone; ADR 0010 (money never added across businesses)
- `database/*`: definer functions with `search_path = ''`, granted only to `jovi_api`, live `platform.can` check; additive migration, no table change
- `security/permissions.md`: 8.6 monthly analytics owner full, export owner yes; checked live in the database
- `web/app.md`: feature behind `index.ts`, TanStack Query, `getApi()`, `t()`, token CSS variables, logic in plain `.ts`, `renderToString` tests; the app does no money math
- `global/encapsulation.md`, `global/reuse.md`: reuse `sheet-cells.ts` (`dollars`, `MONEY_FORMAT`), `download.ts`, `formatMoney`, `features/ui` states and `Table`
- `global/constants-and-text.md`, `global/naming.md`, glossary ("tech", "tech share", "parts")
- `testing/tdd.md`: Given/When/Then names, tests next to code
