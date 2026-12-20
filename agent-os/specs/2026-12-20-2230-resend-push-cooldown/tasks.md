# Tasks: Resend offer push cooldown (B309)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-20

- [x] 1. Spec: shape, acceptance, standards, references; `sendOffers` `techIds` description in
      `packages/shared/src/contract/dispatch.ts`, `pnpm contract`
- [x] 2. Red: pgTAP `supabase/tests/resend_push_cooldown.sql`, `dispatch.routes.db.test.ts`
      cases, contract test for the description
- [ ] 3. Green DB: migration `20261220223000_resend_push_cooldown.sql`
      (`create or replace dispatch.send_offers`, same signature)
- [ ] 4. `pnpm verify` green, reviews, retro, PR ready
