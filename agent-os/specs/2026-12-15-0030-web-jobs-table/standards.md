# Standards for B101

- `web/app.md`: thin route, feature behind `index.ts`, TanStack Query, `getApi()`, `t()`, token CSS variables, `renderToString` tests, page logic in plain `.ts`, `*.dom.test.tsx` only for real DOM needs (Drawer focus)
- `global/encapsulation.md`, `global/reuse.md`: reuse `PageHeader`, `Table`, `Drawer`, `EmptyState`, `LoadingState`, `ErrorState`, `Banner`, `OfflineBanner`, `Button`, `Icon`, `pageState`, `viewAllBusiness`; `StatusPill` moves down from `features/dashboard` to `features/ui`
- `global/constants-and-text.md`: words in `src/i18n/en.ts`, `JOBS_PAGE_SIZE`, `SEARCH_DEBOUNCE_MS` as named constants
- `global/naming.md`, glossary: job statuses, "tech", "Unassigned"
- `database/money-and-time.md`: integer cents shown as dollars; UTC from the API shown in the business time zone
- `security/permissions.md`: page shown by action (`job.view_all`), display only; the search text never goes in the URL
- `testing/tdd.md`: Given/When/Then names, tests next to code
