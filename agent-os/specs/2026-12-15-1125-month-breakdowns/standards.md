# Standards for B191

- `api/http-contract.md`: contract first, `signed_in` + `assertMember` as `getMonthInsights`, 404 for a business you are not in
- `database/money-and-time.md`: integer cents, months in the business time zone, half up rounding
- `database/*` (definer functions, `search_path = ''`, granted to no one but the door function, RLS stays the net); ADR 0010 (money never added across businesses)
- `security/permissions.md`: 8.6 "own only" decided live by `analytics.view_all` in the database
- `web/app.md`: feature behind `index.ts`, TanStack Query, `getApi()`, `t()`, token CSS variables, logic in plain `.ts`, `renderToString` tests
- `global/encapsulation.md`, `global/reuse.md`: reuse B106's `insights.ts` (`monthName`, `showNumber`, `insightsQuery` pattern), `features/ui` states, `formatMoney`
- `global/constants-and-text.md`, `global/naming.md`, glossary ("tech", "Business profit")
- `testing/tdd.md`: Given/When/Then names, tests next to code
