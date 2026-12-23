# Standards that apply

- `web/app.md`: feature door, lazy routes, `getApi()`, page states, plain logic files, `*.dom.test.tsx`, checks at 390 px
- `global/reuse.md`, `encapsulation.md`: parts shared with Settings move down to `features/ui`, never sideways
- `security/permissions.md`: actions not roles, in this business; the API decides
- `security/input-and-data.md`: search values are checked; a logo is checked again by the API
- `api/http-contract.md`: one id per business and one Idempotency-Key per added row, the same on a retry
- `database/money-and-time.md`: prices in whole cents, `centsOfText`
- `global/errors.md`: expected failures get a line, typed text stays
- `global/constants-and-text.md`: every word through i18n, for any trade
- `global/naming.md`, `comments.md`, `folder-structure.md`
- `testing/tdd.md`, `test-types.md`
