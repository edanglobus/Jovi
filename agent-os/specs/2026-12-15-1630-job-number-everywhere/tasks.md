# Tasks: Job number on every job answer (B185)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-15

- [x] 1. Save spec documentation
- [x] 2. Tests (red): contract test for `jobSchema.number`; `jobRow` test; route tests for work
      view, status, cancel, close, correct carrying `number`; stored close and correct answers
      without `number` replayed (repo or DB test); pgTAP `supabase/tests/job_number_answers.sql`
      (each answer function has `number`); permission lines. Test builders get `number: 1001`
- [x] 3. Contract (lands with task 4: a required field fails the pre-commit typecheck until
      `jobRow` maps it): `number` on `jobSchema`, `numberedJobSchema` / `NumberedJob` removed
      from `jobs.ts` and `index.ts`; `pnpm contract`, commit `openapi.yaml`
- [x] 4. Green: `jobRow` maps `number`, `numberedJobRow` removed (create, edit use `jobRow`);
      close and correct stored answers fill a missing number from the job
      (`jobs.stored_job_number`, migration `20261215174200`)
- [ ] 5. `pnpm verify` green, reviewers, retro, PR ready
