# Standards for B285

- `web/app.md`: thin page, logic in plain `.ts` steps and a hook, feature behind `index.ts`, `t()`, tokens only, the API decides
- `global/reuse.md`: `centsOfText`, `firstBusinessWith`, `formatMoney`, `features/ui` components, auth `useOnce`; contract routes from `@jovi/shared`
- `global/encapsulation.md`: `setup` imports `auth` and `ui` only through their doors; the route only renders the page
- `global/constants-and-text.md`: limits from the contract (`MAX_QUOTED_PRICE_CENTS`, name 60), words in `src/i18n/en.ts`
- `database/money-and-time.md`: prices are integer cents, typed dollars turned by `centsOfText`
- `api/http-contract.md`: read error codes and paths (`job_type_name_taken`, `job_types_full`, `priceMinCents`), never messages
- `security/permissions.md`: which business and the redirect are display only from the token; `business.manage` checked by the API
- `testing/*`: Given/When/Then names, steps tested plain, page in a DOM test with the API client on a stubbed fetch
