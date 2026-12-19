# Standards for B196

- `web/app.md`: thin route, feature behind `index.ts`, TanStack Query, `getApi()`, `t()`, token CSS variables, `renderToString` tests, page logic in plain `.ts`
- `global/encapsulation.md`, `global/reuse.md`: reuse `Drawer`, `PagingFooter`, `Button`, `Table`, `firstBusinessWith`, `useBusinessDay`, B102 `techName`, `moneyKey`; reason words the same as the phone's chips
- `global/constants-and-text.md`: words in `src/i18n/en.ts`, `FIX_REQUESTS_PAGE_SIZE` as a named constant
- `global/naming.md`, glossary: "tech", "Fix request" (ask for a fix), "Correction"
- `database/money-and-time.md`: dates in the business time zone, never the browser's
- `security/permissions.md`, `security/input-and-data.md`: page shown by action (`balance.view_all`), display only; the note is user text, shown as text (no HTML)
- `testing/tdd.md`: Given/When/Then names, tests next to code
- ADR 0010 (per business), ADR 0016 (owner web)
- Base: `../2026-12-15-0715-web-money/` (B102), `../2026-12-15-1025-ask-amount-fix/` (B69)
