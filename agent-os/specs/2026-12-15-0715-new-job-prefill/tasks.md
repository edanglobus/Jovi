# Tasks: New job from a customer card (B84)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-15

- [x] 1. Save spec documentation
- [x] 2. Tests (red): `features/customers/customers.test.ts` (button label, shown only with `job.create`); `features/new-job` (`newJobRoute` params, `draftFromCustomer`, `draftOnOpen` with customer, business check, lookup keeps the filled fields)
- [x] 3. `draftFromCustomer` and customer params in `assign.ts` / `NewJobScreen` / `app/new-job.tsx`; `newJobRoute` from the new-job door (green)
- [x] 4. "New job for Tom" button on `CustomerScreen`; i18n lines
- [ ] 5. `pnpm verify`, reviewers, retro, PR ready
