# Tasks: an estimate decision checks what the person saw (B417)

Status: approved
Spec approved by: Edan (V0 acceptance and B385, derived by autopilot) on 2026-12-22

- [x] 1. Save spec documentation; contract: `updatedAt` and `estimate_changed` on
      `decideEstimateByHand`, `pnpm contract` (the route is served already, so `openapi.yaml`
      goes with it). The API takes the field but ignores it until task 4
- [x] 2. Red (`test-writer`): route db tests in `modules/jobs/adapters/http/estimates.routes.db.test.ts`
      (`inOrderAtJobRow` for the two orders), pgTAP in `supabase/tests/estimates.sql` (precision,
      five arguments, grants) and the new signature in `supabase/tests/business_isolation.sql`.
      The 400, idempotency and permission lines may pass at once: the contract and B385 do them
- [x] 3. Green: migration `20261223120000_estimate_seen_version.sql`, from the function body in
      `20261223000000_estimate_by_hand.sql`
- [x] 4. Green: jobs module: `updatedAt` in `HandDecision`, `estimate_changed` in
      `DecideByHandRefusal`, the repo's sixth argument (null when left out), the refusal message
- [x] 5. Docs: `supabase/AGENTS.md` if it names the arguments
- [x] 6. Web, after #734 merged: send `updatedAt`, handle `estimate_changed`; tests first in the
      estimate page tests and its fake API
- [x] 7. `pnpm verify` green, retro done, PR ready
