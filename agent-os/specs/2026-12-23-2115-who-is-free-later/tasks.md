# Tasks: who is free at a later time (B499)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-23

Traces: `product-spec.md` F2 ("Owner picks one tech, several, or all"), F11 (job times and lengths) and F17
("unavailable tech gets no offers"). The list and button are the ones Edan approved for B380 on 2026-12-22.

- [x] 1. Spec; `listTechsFreeAt` in the contract (not in `dispatchRoutes` yet)
- [x] 2. Red (`test-writer`): add the route to `dispatchRoutes`, `pnpm contract`; pgTAP
      `supabase/tests/techs_free_at.sql` and the function list in `business_isolation.sql`; route, use case and
      db route tests; shared `offerTo`; web `who-gets-it.dom.test.tsx` and `new-job-slot.dom.test.tsx`, a
      default answer in `apps/web/test/new-job-api.fake.ts`
- [x] 3. Green: migration `20261224050000_techs_free_at.sql`, dispatch module, mount in `app.ts`
- [x] 4. Green: `offerTo`, web `api.ts`, `who.ts`, `hooks/use-who.ts`, `WhoGetsIt`, one line in `en.ts`
- [x] 5. Docs: `apps/web/AGENTS.md` (Who is free), `supabase/AGENTS.md`, a "done in B499" pointer in B380's `shape.md`
- [x] 6. First load budget (`scripts/web-bundle.mjs`), `pnpm verify`, pgTAP and db tests green, reviews (security,
      database), retro, PR ready
