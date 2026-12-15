# Standards for B105

- `web/app.md`: thin route, feature behind `index.ts`, TanStack Query, `getApi()`, `t()`, token CSS variables, `renderToString` tests, page logic in plain `.ts`, `*.dom.test.tsx` only for Drawer focus
- `global/encapsulation.md`, `global/reuse.md`: reuse `PageHeader`, `Table`, `Drawer`, `StatusPill`, `EmptyState`, `LoadingState`, `ErrorState`, `Banner`, `OfflineBanner`, `Button`, `pageState`; `PagingFooter`, `SEARCH_DEBOUNCE_MS`, `readBusinessDay` move down from `features/jobs` to `features/ui`; `formatUsPhone`, `formatMoney` from `@jovi/shared`
- `global/constants-and-text.md`: words in `src/i18n/en.ts` (`customers.*`), `CUSTOMERS_PAGE_SIZE`
- `global/naming.md`, glossary: customer, job statuses, "tech"
- `api/http-contract.md` (additive response fields, lists and cursor, POST search), `api/modules.md` (jobs door function)
- `database/migrations.md` (new file, `create or replace`), `rls.md`, `money-and-time.md` (cents shown as dollars, UTC shown in the business time zone)
- `security/permissions.md` (page by action `customer.view` + `job.view_all`, display only), `security/input-and-data.md` (search text never in a URL)
- `testing/tdd.md`, `test-types.md`, `permission-matrix.md` ("See customer details" row)
- ADR 0010 (money and rows per business)
