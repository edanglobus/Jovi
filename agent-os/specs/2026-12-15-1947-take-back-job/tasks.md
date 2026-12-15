# Tasks: Owner takes back or reassigns a taken job (B109)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-15

Approval note: every line traces to backlog B109, product spec F1, F11, F17 and 8.6,
v0-acceptance F2, F3 and F11, and the B115 and B108 specs. Two calls with no source are out of
scope with a default (arrived job: refused; new tech: not told, as direct assign); they go to
Edan as a `needs-edan` question.

- [x] 1. Spec: shape (route, migration, API), acceptance, standards. Contract `takeBackJob`
      written and exported, not yet in `dispatchRoutes` (the drift test refuses a route the app
      doesn't serve)
- [ ] 2. Red (`test-writer`): pgTAP `supabase/tests/take_back_job.sql`; `take-back.test.ts`
      (outbox deliver), `take-back.routes.test.ts`, a db route test for the push; add
      `takeBackJob` to `dispatchRoutes`, run `pnpm contract`, stage `apps/api/openapi.yaml`
- [ ] 3. Green, database: new migration with `dispatch.take_back_job`, grants to `jovi_api` only
- [ ] 4. Green, API: repo, use case with `outbox`, route beside `assignJob`, wiring in
      `apps/api/src/modules/dispatch/index.ts`
- [ ] 5. `pnpm verify` green, reviews (`db-reviewer`, `security-reviewer`), retro, PR ready
