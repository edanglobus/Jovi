# Tasks: estimate decided by hand (B385)

Status: approved
Spec approved by: Edan (#633 on 2026-12-22, details derived by autopilot) on 2026-12-22

- [x] 1. Save spec documentation; contract `decideEstimateByHand` in
      `packages/shared/src/contract/estimates.ts`, exported, not in `estimateRoutes` yet
- [x] 2. Red (`test-writer`): move `decisionFields` into `estimateSchema`, add the route to
      `estimateRoutes`, `pnpm contract`, stage `apps/api/openapi.yaml`; pgTAP in
      `supabase/tests/estimates.sql`; route db tests in `modules/jobs`. Test data that writes a
      decided estimate directly now needs `decided_how`
- [x] 3. Green: migrations `20261223000000_estimate_by_hand.sql`, `..000100` (index), `..000200`
      (validate): columns, checks, audit columns, frozen trigger, shared write helper, both decide
      functions, the answer
- [x] 4. Green: jobs module: port, repo (stored answers without the new fields read as null), use
      case with `deliverDue`, route, refusal messages. Reuse `EstimateDecision` from `@jovi/shared`
- [x] 5. Docs: `supabase/AGENTS.md` definer list, glossary "Estimate" (or marked by hand),
      `architecture.md` estimates lines
- [x] 6. `pnpm verify` green, retro done, PR ready
