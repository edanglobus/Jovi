# Tasks: web uses one shared `isUuid` from `@jovi/shared` (B292)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-19 (traces to backlog row B292, the #493 review follow-up; refactor, no product decision)

- [x] 1. Save spec documentation
- [ ] 2. Write failing tests: `isUuid` cases in `packages/shared/src/ids.test.ts`, the four call sites with uppercase v4 and bad values, no uuid regex left in `apps/web/src` non-test files (red)
- [ ] 3. `ids.ts`: `isUuid`; export it from the shared door next to `isUuidV7`
- [ ] 4. Four web files use `isUuid` and drop their local `UUID`
- [ ] 5. `pnpm verify` green, reviewers, retro, PR ready
