# Standards for B102

- `web/app.md`: thin route, feature behind `index.ts`, TanStack Query, `getApi()`, `t()`, token CSS variables, `renderToString` tests, page logic in plain `.ts`
- `global/encapsulation.md`, `global/reuse.md`: reuse `PageHeader`, `StatCard`, `Table`, `StatusPill`, `Drawer`, `PagingFooter`, `Banner`, `OfflineBanner`, `EmptyState`, `LoadingState`, `ErrorState`, `pageState`, `firstBusinessWith`, `useBusinessDay`; balance totals, order and settle side move down from the phone to `@jovi/shared`, never copied sideways
- `global/constants-and-text.md`: words in `src/i18n/en.ts`, page sizes as named constants
- `global/naming.md`, glossary: "tech", "Balance", "Settlement", "Close week", "Correction"
- `database/money-and-time.md`: integer cents shown as dollars only on screen (`formatMoney`); dates in the business time zone, never the browser's
- `security/permissions.md`: page shown by action (`balance.view_all`, `settlement.manage`), display only; the API decides
- `api/http-contract.md`: Idempotency-Key on `closeSettlement`, one per confirm step
- `testing/tdd.md`: Given/When/Then names, tests next to code
- ADR 0010 (balances per business, never added across businesses), ADR 0016 (owner web)
