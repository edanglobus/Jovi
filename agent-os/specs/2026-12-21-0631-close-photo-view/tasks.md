# Tasks: Close photo on past job (B314)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-21

Every line traces to product spec 1 (jobs saved with photos), F4 (close has a photo), F12 (owner
sees all closed jobs), 8 and 8.6 (private `job-media`, short signed links, deny by default), and
the approved designs 268:9504, 268:9584, 268:9666, 269:13625, 269:13899 (base 73:4165). Choices
in `shape.md` "Decisions" are small and reversible; the rest of Past job is out of scope.

- [x] 1. Save spec documentation; contract `getJobClosePhoto` in `contract/files.ts` (exported,
      not yet in `fileRoutes`)
- [ ] 2. Red (`test-writer`): add the route to `fileRoutes`, `pnpm contract`, stage
      `openapi.yaml`; API route and db tests; phone `past-job.test.ts` and history row test; web
      `close-photo.test.ts` and drawer dom test
- [ ] 3. Migration `files.close_photo(business, job)`, `FilesRepo.closePhoto`,
      `application/close-photo.ts`, route, wiring
- [ ] 4. Phone: `features/past-job` (door, `routes.ts`, `past-job.ts`, hooks, `PastJobScreen`,
      `ClosePhotoCard`, `PhotoFullScreen`), `app/past-job/[jobId].tsx` and its stack line, Month
      detail done rows open it for `job.view_all`; `pastJob.*` text
- [ ] 5. Web: `close-photo.ts`, `use-close-photo.ts`, `ClosePhotoCard`, `PhotoOverlay`, card in
      `JobDrawer` under Money for done jobs; `jobs.closePhoto.*` text
- [ ] 6. Check on a device and in the browser: photo, expired link Try again, pinch zoom, Esc
- [ ] 7. `pnpm verify` green, retro done, PR ready
