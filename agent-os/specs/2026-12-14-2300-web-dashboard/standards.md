# Standards for B100

- `web/app.md`: thin routes, feature behind `index.ts`, TanStack Query for server data, `getApi()`, `t()`, tokens only, start/end, tests in node with `renderToString`, page logic in plain `.ts`
- `global/encapsulation.md`: `dashboard` uses `ui`, `auth` only through their doors
- `global/reuse.md`: `PageHeader`, `Table`, `EmptyState`, `LoadingState`, `ErrorState`, `OfflineBanner`, `pageState` from `features/ui`; `formatMoney`, `formatDate`, `businessesFromToken` from `@jovi/shared`
- `global/constants-and-text.md`: words in `src/i18n/en.ts`, refresh time as a named constant
- `global/naming.md`, glossary: job statuses and "tech" words
- `database/money-and-time.md`: Cents, integer math, `formatMoney` only to show; UTC from the API, day shown as the business day
- `security/permissions.md`: cards shown by action (`balance.view_all`), display only
- `testing/*`: Given/When/Then names, tests next to code
