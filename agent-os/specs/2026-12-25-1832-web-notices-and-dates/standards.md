# Standards that apply

- `database/money-and-time.md`: UTC in, shown in the business's zone
- `global/reuse.md`: `formatDate` of `@jovi/shared`, `useBusinessDay` of `features/ui`; no second zone read
- `global/encapsulation.md`: `features/ui` only through its `index.ts`
- `security/permissions.md`: nothing read before a refusal shows after it; the API decides
- `web/app.md`: page states; the first load stays in budget
- `testing/tdd.md`: red first; no old test is weakened
