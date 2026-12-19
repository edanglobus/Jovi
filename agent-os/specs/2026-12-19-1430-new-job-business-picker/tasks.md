# Tasks: business picker on New job (B80)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-19

- [x] 1. Save spec documentation; contract `listMyBusinesses` in `packages/shared/src/contract/identity.ts`, exported from `@jovi/shared` (not yet in `identityRoutes`)
- [x] 2. Write failing tests (red): API route tests for `GET /v1/me/businesses` (add to `identityRoutes`, `pnpm contract`, stage `apps/api/openapi.yaml`); plain phone tests for the chosen business, row visibility, sheet lines, last used store
- [x] 3. API: identity use case + db adapter (`identity.my_businesses()` definer for `jovi_api`, migration `20261219235800`, live memberships, owner flag), `mountRoute`
- [x] 4. Phone: `business.ts` (`chosenBusinessId`, `businessRow`, `rowTap`, `pickerSheet`, `pickBusiness`), `last-business-store.ts`, `hooks/use-my-businesses.ts`
- [x] 5. Phone: `BusinessRow` and `BusinessPickerSheet` (feature components, like the other sheets), wired in `NewJobScreen`; words through `t()`
- [x] 6. Save last used on pick and on send
- [x] 7. Docs: file headers, `apps/mobile` new-job notes if any
- [ ] 8. Finish
  - [x] `pnpm verify` green
  - [ ] reviewers
  - [ ] retro done, PR ready
