# Tasks: New job sends the picked place (B207)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot; backlog B207, product-spec F1 and F2, v0-acceptance F2, ADR 0019, B62 spec Out of scope, approved design owner-companion-new-job 2026-12-13) on 2026-12-15

- [x] 1. Spec: shape, acceptance, standards (changed bodies only, no new route, no migration)
- [ ] 2. Red (`test-writer`): `createJob` and `editJob` bodies swap `place` for `placeId` in
      `contract/jobs.ts`, `pnpm contract`, stage `openapi.yaml`; update the B62 route tests that
      send `place`; jobs `place-lookup`, create and edit route tests; mobile `form.test.ts`,
      `address-search.test.ts`, `customer-prefill.test.ts`
- [ ] 3. Green, API: `application/place-lookup.ts`, create and edit use it, shared address
      limiter in `jobs.routes.ts`, wiring in `modules/jobs/index.ts`
- [ ] 4. Green, mobile: draft `picked`, `toCreateBody` `placeId`, `pick` answer, hooks store and
      clear it
- [ ] 5. `pnpm verify` green, reviews, retro, PR ready
