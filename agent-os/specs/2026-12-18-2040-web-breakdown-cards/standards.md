# Standards for B247

- `web/app.md`: logic in plain `.ts` tested in node, words through `t()`, token CSS variables, `renderToString` tests; the app does no money math (shares and bar sizes only)
- `global/reuse.md`: reuse `BreakdownCard`, `Bar`, `oneLine`, `cardsRow`, `size`, `percent`, `money` and `jobs.payment.*`, `jobs.detail.source.*` words
- `global/constants-and-text.md`, `global/naming.md`, glossary: `WEEKDAYS`, `DAY_HOURS`, `paymentMethods`, `leadSources` from `@jovi/shared`
- `global/encapsulation.md`: stay inside `features/insights`; no change to `features/jobs` (B227 in flight)
- `testing/tdd.md`: Given/When/Then names, tests next to code
