# Tasks: setup steps 2 and 3 use the business made in step 1 (B291)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-19

- [x] 1. Save spec documentation
- [x] 2. Write failing tests: `setupSearch` and `setupBusiness` (plain), step 1 to step 2 with `businessId`, step 2 to step 3 with it, steps 2 and 3 with two businesses, foreign id, bad id, one business, none (red)
- [x] 3. `setup-steps.ts`: `setupSearch`, `setupBusiness`; export `setupSearch` from the setup door
- [x] 4. `useSetUp` passes the made id to `onDone`; `routes/root.tsx` navigates with `search: { businessId }`
- [x] 5. `use-setup-job-types.ts` and `use-setup-invite.ts` read the search and use `setupBusiness` (null still goes home); step 2 passes `businessId` to step 3
- [x] 6. `routes/setup-job-types.tsx` and `routes/setup-invite.tsx` get `validateSearch: setupSearch`
- [x] 7. Docs: `apps/web/AGENTS.md` setup line; file headers
- [ ] 8. Finish
  - [x] `pnpm verify` green
  - [ ] reviewers
  - [ ] retro done, PR ready
