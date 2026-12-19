# Standards for B212

- `web/app.md`: feature behind `index.ts`, TanStack Router search for page state in the URL, TanStack Query, hooks hold the logic, page logic in plain `.ts`
- `security/permissions.md`: the page shows by action (`analytics.view_all`), display only; B never shows or asks with A's picks
- `global/reuse.md`: reuse `insightsSearch`, `viewAllBusiness` and the existing business-change block in `use-insights.ts`; no new helper copies
- `testing/tdd.md`: Given/When/Then names, tests next to code
- ADR 0016 (owner web)
