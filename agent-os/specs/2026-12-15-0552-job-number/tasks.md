# Tasks: Job number per business (B155)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-15

- [x] 1. Save spec documentation
- [ ] 2. Contract: `JOB_NUMBER_START`, `jobNumberSchema`, `numberedJobSchema` (`NumberedJob`);
      `createJob` answers `numberedJobSchema`; `number` on `boardJobSchema`, `jobListItemSchema`;
      `q` description. Exported from `@jovi/shared`. Lands with task 4, not before: required
      new fields fail the pre-commit typecheck until the board and search repos and the create
      route map `number` and the app fixtures carry it. Red tests check `number` at run time
- [ ] 3. Tests (red): pgTAP `supabase/tests/job_number.sql` (first 1001, per business, unique
      index, delete keeps count, number fixed, backfill order, `search_jobs` by number and
      scope); DB-backed race test (two creates at once, `pnpm test:db`); repo and route tests for
      the three answers; `pnpm contract`, commit `openapi.yaml`; app fixtures get `number`
- [ ] 4. Migrations (green): column + backfill + not null; `jobs_business_number` unique index
      (own file); `jobs.set_job_number` trigger, `jobs.job_answer`, `jobs.board_row`,
      `jobs.search_jobs` replaced; `numberedJobRow` and the board and search rows read `number`
- [ ] 5. `pnpm verify` green, reviewers (`db-reviewer`, `security-reviewer`), retro, PR ready
