# Standards for B190

- `web/app.md`: thin route, feature behind `index.ts`, TanStack Query, `getApi()`, `t()`, token CSS variables, `renderToString` tests, page logic in plain `.ts`
- `global/encapsulation.md`, `global/reuse.md`: reuse `PageHeader`, `Banner`, `OfflineBanner`, `ErrorState`, `LoadingState`, `pageState`, `viewAllBusiness`, B106's `MonthMenu`, `insightsQuery`, `monthName`; `monthChoices` gains a count in `@jovi/shared`, never copied
- `global/constants-and-text.md`: words in `src/i18n/en.ts`
- `global/naming.md`, glossary: "Business profit", "tech"
- `database/money-and-time.md`: integer cents shown as dollars only on screen; months are the business's, never the browser's
- `security/permissions.md`: page shown by action (`analytics.view_all`), display only
- `testing/tdd.md`: Given/When/Then names, tests next to code
- ADR 0010 (money never added across businesses), ADR 0016 (owner web)
