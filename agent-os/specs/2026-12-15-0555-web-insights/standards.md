# Standards for B106

- `web/app.md`: thin route, feature behind `index.ts`, TanStack Query, `getApi()`, `t()`, token CSS variables, `renderToString` tests, page logic in plain `.ts`
- `global/encapsulation.md`, `global/reuse.md`: reuse `PageHeader`, `Button`, `Icon`, `Banner`, `OfflineBanner`, `EmptyState`, `LoadingState`, `ErrorState`, `pageState`, `viewAllBusiness`; `StatCard` moves down from `features/dashboard` to `features/ui`; `monthChoices` and `monthBounds` move down from the phone to `@jovi/shared`, never copied sideways
- `global/constants-and-text.md`: words in `src/i18n/en.ts`, `EXPORT_MAX_JOBS` and `XLSX_MIME_TYPE` from `@jovi/shared`
- `global/naming.md`, glossary: "tech", "Business profit", job statuses
- `database/money-and-time.md`: integer cents shown as dollars only on screen; months read in the business time zone, never the browser's
- `security/permissions.md`: page shown by action (`analytics.view_all`), display only; export filters in the POST body, never the URL
- `testing/tdd.md`: Given/When/Then names, tests next to code
- ADR 0010 (money never added across businesses), ADR 0016 (owner web)
