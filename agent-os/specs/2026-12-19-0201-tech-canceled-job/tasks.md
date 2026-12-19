# Tasks: The tech's canceled job view (B244)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-19

Approval note: every line traces to product-spec F1, F17 and 8.6, v0-acceptance (no money
moves on cancel), the B108 and B161 specs, issue #327 (Edan, 2026-12-18) and the approved
design Job / Canceled by owner / Default (2026-12-18). The fixed row words come from the
design and are true today. No line needs a new product decision.

- [x] 1. Spec: shape, acceptance, standards; contract `getCanceledJob` (not yet in `jobRoutes`)
- [x] 2. Red (`test-writer`): add `getCanceledJob` to `jobRoutes`, `pnpm contract`;
      `supabase/tests/canceled_view.sql`, API route and use case tests, `contract/jobs.test.ts`,
      `apps/mobile/src/features/tech-job/canceled.test.ts`
- [x] 3. Green: migration `jobs.canceled_view`, `business_isolation.sql` definer list, API repo,
      use case, route, wiring; app `canceled.ts`, `use-canceled-job.ts`, `CanceledJob.tsx`,
      `JobScreen` on `not_found`, i18n keys
- [x] 4. `pnpm verify` green, reviews (`code-reviewer`, `security-reviewer`, `db-reviewer`,
      `spec-verifier`), PR ready
- [x] 5. Retro (run): PR `## Learnings`
