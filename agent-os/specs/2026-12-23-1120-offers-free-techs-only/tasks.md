# Tasks: send offers to free techs only (B501)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-23

Traces: `product-spec.md` F2 ("Owner picks one tech, several, or all") and F17 ("unavailable tech gets no
offers"), `v0-acceptance.md` F2 ("A disabled tech gets no offers"). The web part keeps what B380 does
(approved 2026-12-22) and moves the choice to the API.

- [x] 1. Spec; `only`, `askedTechIds`, `skipped` in the contract, `pnpm contract`
- [x] 2. Red (`test-writer`): pgTAP `supabase/tests/offers_free_techs_only.sql`; contract, use case and
      `dispatch.routes.db.test.ts`; web `dispatch.test.ts` and `who-gets-it.dom.test.tsx`. The B380 tests of
      `getFreeTechs`, the board read again and the second send are replaced: this spec changes that
      behavior. `new-job-api.fake.ts` must skip or refuse as the API does
- [ ] 3. Green: migration `20261223231000_offers_free_techs_only.sql`, dispatch module, then the
      two `.default([])` out of the contract and `pnpm contract`
- [ ] 4. Green: web New job, less code in `dispatch.ts`, `who.ts`, `use-who.ts`
- [ ] 5. Docs: `apps/web/AGENTS.md` (Who is free), `supabase/AGENTS.md` (`send_offers`), a pointer to this
      spec in B380's `shape.md`
- [ ] 6. `pnpm verify`, pgTAP and API db tests green, reviews (security, database), retro, PR ready
