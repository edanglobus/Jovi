# Standards for B291

- `web/app.md`: thin pages, logic in hooks and plain `.ts`, route search through `validateSearch`, the API decides
- `security/permissions.md`: the business pick is display only and never falls back to another business when an id is given; the API checks every call
- `global/encapsulation.md`: routes take `setupSearch` from the setup door; `setup` uses `auth` and `ui` only through their doors
- `global/reuse.md`: uuid check as in `customersSearch`; `useBusinesses`, `useOnce` reused
- `testing/*`: Given/When/Then names, pages in DOM tests with the API client on a stubbed fetch
