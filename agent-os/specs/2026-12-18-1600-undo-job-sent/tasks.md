# Tasks: Undo on the "Job sent" toast (B233)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-18

Approval note: every line traces to Edan's answer on #219, the approved Today / Job sent design
(Undo on the toast) and the B79 and B109 specs. A toast after Assign directly or I'll take it has
no design: out of scope, question for Edan.

- [x] 1. Spec: shape, acceptance, standards; contract `pullBackJob`
- [x] 2. Red: pgTAP `supabase/tests/pull_back_job.sql`, `pull-back.test.ts`,
      `pull-back.routes.test.ts`, app `sent-toast.test.ts`; `pnpm contract`
- [x] 3. Green, database: migration with `dispatch.pull_back_job`, `jobs.take_back` and
      `jobs.check_status_move` replaced
- [x] 4. Green, API: repo, use case, route, wiring in `modules/dispatch/index.ts`
- [x] 5. Green, app: toast keeps the job, Undo button, board read again
- [ ] 6. `pnpm verify` green, reviews, retro, PR ready
