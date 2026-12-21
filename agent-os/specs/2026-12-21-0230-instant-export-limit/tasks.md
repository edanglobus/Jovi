# Tasks: instant export limit down to 2,000 jobs (B304)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-21
(Every line traces to the B173 spec (size threshold, "lowering it to EXPORT_INSTANT_MAX_JOBS is
the last step", LE4, LE10, LE18, CE9), product spec F12 (background export) and 444 (tech
exports own only), v0-acceptance F12 (the file holds the filtered list), and the B302 / B303
specs (screens choose by `EXPORT_INSTANT_MAX_JOBS`). No new product decision.)

- [x] 1. Save spec documentation; contract 422 text, `pnpm contract`
- [ ] 2. Red (`test-writer`): `export.routes.test.ts` (IL1 to IL4, IL9 to IL11),
      `export-queue.routes.test.ts` (IL5), `build-jobs-export.test.ts` (IL6),
      `export-compare.test.ts` (IL7), `contract/analytics.test.ts` (IL8). Existing tests that
      use `EXPORT_MAX_JOBS + 1` for `exportJobs` move to `EXPORT_INSTANT_MAX_JOBS + 1`
- [ ] 3. Green: `jobsExportFile` takes `max`; `exportJobs` passes `EXPORT_INSTANT_MAX_JOBS`,
      `buildJobsExport` passes `EXPORT_MAX_JOBS`; constant comments
- [ ] 4. `pnpm verify` green, reviewers, retro, PR ready
