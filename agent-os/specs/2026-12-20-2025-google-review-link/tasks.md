# Tasks: Google review link (B295)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot; product-spec F6 and Flows, Edan's answer on issue #428) on 2026-12-20

- [x] 1. Save spec documentation (shape, acceptance, standards, references); contract
      `suggestBusinessPlaces` and `googlePlaceSchema` in `packages/shared/src/contract/identity.ts`
- [x] 2. Red (test-writer): add `suggestBusinessPlaces` to `routes.ts`, add `googlePlace` to
      `businessDetailsSchema` and the PATCH body, `pnpm contract`; pgTAP for the migration;
      maps adapter, identity unit, route and db tests; web dom tests
- [x] 3. Green: maps `kind`, migration (columns, checks, audit rows, `update_business`,
      `business_details_json`), identity port, use cases, repo, routes, `app.ts` wiring
- [x] 4. Green: web `features/settings` (page, drawer, search hook), `settings.*` i18n keys
- [x] 5. Refactor; `supabase/AGENTS.md` definer list and B113 shape notes if wrong
- [x] 6. `pnpm verify` green, retro done, PR ready
