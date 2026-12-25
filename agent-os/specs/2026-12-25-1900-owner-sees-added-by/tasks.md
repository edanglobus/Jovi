# Tasks: the owner sees who added a job, a tech sees their own note (B438, B601)

Status: approved
Spec approved by: Edan on 2026-12-22 (parent spec `2026-12-22-2200-tech-web-accounts`, slice derived by autopilot on 2026-12-25)

- [x] 1. Spec
- [ ] 2. Merge `pre-develop` with PR 916 in it
- [ ] 3. Red, shared and API: `addedByTech`; `isOwnNote` in the contract, `pnpm contract`; `job-work` tests and `own-jobs.routes.db.test.ts`; `supabase/tests`
- [ ] 4. Red, web: Details, History, the notice row, `/jobs?job=`
- [ ] 5. Red, phone: Owner job head, Past job line, note label
- [ ] 6. Migration: `jobs.is_own_note`, `jobs.work_view`
- [ ] 7. API: `job-work.repo.ts`, port, route
- [ ] 8. Shared rule, then web: `detail.ts`, `JobDetails`, `NotificationRow`, `drill.ts`, `use-jobs.ts`
- [ ] 9. Phone: `owner-job.ts`, `past-job-money.ts`, `job-details.ts`; measure the bundle
- [ ] 10. `apps/web/AGENTS.md`, `supabase/AGENTS.md`
- [ ] 11. Look at the built pages, wide and at 393 px
- [ ] 12. `pnpm verify` green, reviewers (code, spec, security, db), retro, PR ready
