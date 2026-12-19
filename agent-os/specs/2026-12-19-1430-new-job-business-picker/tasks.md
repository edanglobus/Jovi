# Tasks: business picker on New job (B80)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-19

- [x] 1. Save spec documentation; contract `listMyBusinesses` in `packages/shared/src/contract/identity.ts`, exported from `@jovi/shared` (not yet in `identityRoutes`)
- [ ] 2. Write failing tests (red): API route tests for `GET /v1/me/businesses` (add to `identityRoutes`, `pnpm contract`, stage `apps/api/openapi.yaml`); plain phone tests for the chosen business, row visibility, sheet lines, last used store
- [ ] 3. API: identity use case + db adapter (caller token under RLS, live memberships, owner flag), `mountRoute`
- [ ] 4. Phone: `business.ts` (`chosenBusinessId`, `pickerLines`), `last-business-store.ts`, `hooks/use-my-businesses.ts`
- [ ] 5. Phone: `BusinessRow` and `BusinessPickerSheet` from `@jovi/ui`, wired in `NewJobScreen`; words through `t()`
- [ ] 6. Save last used on pick and on send
- [ ] 7. Docs: file headers, `apps/mobile` new-job notes if any
- [ ] 8. Finish
  - [ ] `pnpm verify` green
  - [ ] reviewers
  - [ ] retro done, PR ready
