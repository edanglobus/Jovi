# Tasks: Owner sees why a tech gave a job back (B198)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-19

Every line traces to the approved design `design/mobile/new-settle-ups-job-share-and-give-backs`
(Owner job / Given back, `208:8468`) and B115's stored hand-backs.

- [x] 1. Save spec documentation; `jobGivenBackSchema` in `packages/shared/src/contract/jobs.ts`,
      exported from `packages/shared/src/index.ts`
- [x] 2. Red (test-writer): add `givenBack: jobGivenBackSchema.nullable()` to `jobDetailSchema`,
      `pnpm contract`, stage `apps/api/openapi.yaml`, fix `JobDetail` fixtures with
      `givenBack: null`; write the tests from `acceptance.md`
- [x] 3. Database: migration with `dispatch.last_hand_back` and `jobs.job_detail` replaced
- [x] 4. API: `job-detail.repo.ts` reads `given_back`
- [x] 5. Phone: `owner-job.ts` banner and "Unassigned again", `OwnerJobScreen` banner, `t()` keys
- [ ] 6. `pnpm verify` green, reviewers, retro, PR ready
