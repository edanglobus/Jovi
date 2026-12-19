# Standards for B239

- `api/http-contract.md`: contract first; `export.run` access plus `assertCan`; 404 for a business you are not in, 403 for a missing action; errors listed
- `database/money-and-time.md`: integer cents in the API, dollars only in sheet cells; months in the business time zone
- `security/permissions.md`: 8.6 export owner yes, tech own only; analytics owner full; export audited
- `web/app.md`: feature behind `index.ts`, TanStack Query, `getApi()`, `t()`, token CSS variables, logic in plain `.ts`, tests next to code; the app does no money math
- `global/encapsulation.md`, `global/reuse.md`: reuse `export-jobs.ts` (`readList`, `jobsSheet`), `sheet-cells.ts`, `MonthNumbersRepo`, `download.ts`, `useExport`, `ExportButton`, `ExportResult`, `exportBanner`
- `global/constants-and-text.md`, `global/naming.md`, glossary
- `testing/tdd.md`: Given/When/Then names, tests next to code
