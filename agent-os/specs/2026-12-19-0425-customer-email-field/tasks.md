# Tasks: customer email field on create job and close (B133)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-19

- [x] 1. Spec: shape.md, acceptance.md, standards.md
- [x] 2. Red (test-writer): `packages/shared/src/contract/customers.test.ts` (workContactSchema);
      `supabase/tests/work_view_email.sql` (creator sees, others null, B not found, grants);
      `apps/api/src/modules/jobs/adapters/http/job-work.routes.db.test.ts` (new file, email by creator)
      and `job-work.routes.test.ts` (answer shape);
      `apps/mobile/src/features/new-job/form.test.ts`, `draft-store.test.ts`;
      `apps/mobile/src/features/tech-job/close-form.test.ts`; i18n text in those tests;
      `getJobWork` uses `workContactSchema`, `pnpm contract`, stage `apps/api/openapi.yaml`
- [x] 3. Migration `<ts>_work_view_email.sql`: replace `jobs.work_view` (reads `customers.email_of`)
- [x] 4. Green: `job-work.repo.ts` parses `workContactSchema`; mobile draft + form + New job field;
      close form email + prefill + Close screen field; i18n `en.ts`
- [ ] 5. `pnpm verify` green, reviewers, retro, PR ready
