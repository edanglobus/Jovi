# Tasks: Resend to the techs the owner picks (B297)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-20

- [x] 1. Spec: shape, acceptance, standards, references; `sendOffers` `techIds` description in
      `packages/shared/src/contract/dispatch.ts`, `pnpm contract`
- [ ] 2. Red: pgTAP `supabase/tests/resend_picked_offers.sql`, `dispatch.routes.db.test.ts`
      cases, contract test for the description, web `resend.test.ts` and jobs page DOM tests
- [ ] 3. Green DB: migration `20261220203300_resend_picked_offers.sql`
      (`create or replace dispatch.send_offers`, same signature)
- [ ] 4. Green web: `resend.ts` (rows, order, words, button), `hooks/use-resend.ts` (picks,
      free techs query, send, errors), `components/ResendTechs.tsx`, `JobDrawer.tsx` wiring,
      i18n `jobs.resend.*`
- [ ] 5. `apps/web/AGENTS.md` jobs line: Resend opens the pick list and sends `techIds`
- [ ] 6. `pnpm verify` green, reviews, retro, PR ready
