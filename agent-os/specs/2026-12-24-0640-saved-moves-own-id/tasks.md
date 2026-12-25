# Tasks: saved moves and photos are only for the caller's own job, the saved list stays tidy (B577, B578)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-24

- [x] 1. Spec, and the contract: `techId` and `job_tech_changed` on `moveJobStatus` and `startAttachmentUpload`
- [x] 2. Red, API: `job-status.routes.test.ts`, its db test, `files.routes.test.ts`, `files.routes.db.test.ts`, pgTAP for
      `jobs.file_tech` and the new key of `files.start_upload`
- [x] 3. Red, phone: `status-point.test.ts`, `work.test.ts`, `own-id-hooks.test.ts`, `offline-moves.test.ts`,
      `photo-outbox.test.ts`, `broken-saved.test.ts`, `close-outbox.test.ts`, `send-photo.test.ts`, `sign-out-warning.test.ts`.
      Old tests that expect a saved body with no `techId`, or the old words, change only in that
- [x] 4. Green, API: `job-status.repo.ts`, `move-status.ts`, its route; migration `20261224191000`, `files.repo.ts`,
      `start-upload.ts`, its route
- [x] 5. Green, phone B577: the id in one place of `close-outbox.ts`, `moveBody`, `moveOutcome`, `sendPhoto`, the text
- [x] 6. Green, phone B578: `keptNames`, `tidyPhotos`, `UnsentSource.tidy`, the order and hold of closes
- [x] 7. Docs: the saved list lines in `apps/mobile/AGENTS.md`
- [ ] 8. Phone bundle measured under the cap, `pnpm verify`, reviews (code, security), retro, PR ready
