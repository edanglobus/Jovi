# Standards for B192

- `api/http-contract.md`: contract first (applied with the red tests, see `shape.md`), answer checked against it
- `database/money-and-time.md`: integer cents, months, weekdays and hours in the business time zone, half up basis points
- `database/*`: definer functions with `search_path = ''`, granted to no one but the door function; a return type change is drop and create in a new migration, never edit a merged one; ADR 0010 (one business per sum)
- `security/permissions.md`: 8.6 "own only" by `analytics.view_all`, live in the database
- `web/app.md`: logic in plain `.ts` tested in node, words through `t()`, reuse `jobs.payment.*`
- `global/reuse.md`, `global/constants-and-text.md`: `paymentMethods`, `leadSources` from `@jovi/shared`; `WEEKDAYS`, `DAY_HOURS` constants
- `testing/tdd.md`: Given/When/Then names; update B191 exact-shape fixtures in the red commit
