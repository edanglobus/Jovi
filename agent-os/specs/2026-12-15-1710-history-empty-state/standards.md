# Standards for B215

- `web/app.md`: page states through `pageState`/`insightsState` (`isEmpty`), `EmptyState` from
  `features/ui`, logic in `archive.ts`, page without hooks tested with `renderToString`
- `global/reuse.md`: reuse `EmptyState`, `insights.empty`, `insightsState`; never copy them
- `global/encapsulation.md`: everything inside `features/insights`, through its `index.ts`
- `global/constants-and-text.md`: the new body in `src/i18n/en.ts` (`insights.historyEmptyBody`)
- `security/permissions.md`: display only, by action (`analytics.view_all`); the API decides
- `testing/tdd.md`: Given/When/Then names, tests next to code
