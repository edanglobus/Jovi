# Tasks: a close is for the tech the owner saw (B535)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-23 (review of #823)

- [x] 1. Spec; `techId` and `job_tech_changed` in the contract (`closeJob`, `previewJobClose`), `pnpm contract`
- [x] 2. Red: `job-close.routes.db.test.ts` (close, race with `inOrderAtJobRow`, preview, permissions),
      `close-job.test.ts` and `preview-close` route tests, `packages/shared/src/close-job.test.ts`,
      web `close-job-send.dom.test.tsx` and `close-job-stays.dom.test.tsx`. Old exact-body tests of the web got `techId`
- [x] 3. Green, API: `CloseRequest.techId`, the compare in `job-close.repo.ts`, the new outcome through
      `close-job.ts` and `job-close.routes.ts`; the same in ledger's `preview-close.ts` and its route
- [x] 4. Green, shared and web: `close-job.ts`, `use-close-job.ts`, `CloseJob.tsx`, `en.ts`
- [x] 5. Docs: `apps/web/AGENTS.md` (Close the job), `permission-matrix.md`, the "Still open" line in
      `2026-12-23-0951-owner-close-early/shape.md`
- [x] 6. `pnpm verify`, API db tests, reviews (code, security), retro, PR ready
- [x] 7. New backlog row (the run adds it): the phone sends the caller's own id with a close, also a saved one
