# Standards for B317

- `apps/mobile/AGENTS.md`, `mobile/*` (thin screens, hooks, `t()`, tokens, `@jovi/ui` `StateCard`)
- `global/encapsulation.md` (one door per feature: read `features/money` through its `index.ts`),
  `naming.md`, `constants-and-text.md`
- `security/permissions.md` (`balance.view_own` vs `balance.view_all`; the API decides)
- `database/money-and-time.md` (cents, days in the business time zone)
- `testing/tdd.md`, `permission-matrix.md`, `test-types.md`
