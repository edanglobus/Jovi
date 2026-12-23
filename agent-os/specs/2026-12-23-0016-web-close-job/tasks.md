# Tasks: close the job in the web side panel (B321)

Status: approved, except the open question in `shape.md`
Spec approved by: Edan on 2026-12-22, for the parent spec `../2026-12-22-2300-web-side-panel/`;
autopilot derived these lines from it. "Differences" and the Arrived-only button are autopilot's

- [x] 1. Save spec documentation (no contract change, no table)
- [ ] 2. Write failing tests for every acceptance line (red)
- [ ] 3. Move the pure close rules to `packages/shared/src/close-job.ts`; phone files re-export (green, phone tests unchanged)
- [ ] 4. Web logic: `close.ts` (form, words, answers), `hooks/use-close-job.ts`, `hooks/use-close-preview.ts` (green)
- [ ] 5. Photo: canvas shrink and upload in `finished-photo.ts` (green)
- [ ] 6. `CloseJob.tsx`, `PartsEditor.tsx`, the footer's `close` button, `JobDrawer` and page wiring (green)
- [ ] 7. `apps/web/AGENTS.md`, picture against `design/v4/side-panel/web-close-job.png`
- [ ] 8. `pnpm verify` green, `code-reviewer` and `security-reviewer`, retro

## Old test lines that change

- `panel.test.ts` and `job-panel.dom.test.tsx`: `arrived` with `job.close` has Close the job as its
  main button; `accepted` and `on_the_way` keep no main button
