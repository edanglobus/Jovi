# Tasks: web export, a list that grew past 2,000 goes to the queue (B312)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-21
(Every line traces to product spec F12 (export built as a background job), v0-acceptance F12,
the approved design `253:13033` ("Over 2,000 jobs: queued"), and the B173, B303 and B304 specs
(LE8, WQ1 to WQ12, WQ24, WQ25, IL1; B304 Out of scope row 1). No new product decision.)

- [x] 1. Save spec documentation
- [x] 2. Red (`test-writer`): `insights-export-queue.dom.test.tsx` (XL1, XL2, XL4 to XL7, XL9,
      XL10), `archive-export-queue.dom.test.tsx` (XL3), `compare-page.dom.test.tsx` (XL8).
      The instant 422 tests that expect the 10,000 banner (`insights-page.dom.test.tsx`,
      `archive-page.dom.test.tsx`, `use-export.dom.test.tsx`) move to the queue's 422 or to the
      re-route
- [x] 3. Green: `runExport` queues the same body on the instant `export_too_large` of a job
      list; `exportBanner` comment
- [x] 4. Docs: `apps/web/AGENTS.md` insights export line if it names the 10,000 banner
- [ ] 5. `pnpm verify` green, reviewers, retro, PR ready
