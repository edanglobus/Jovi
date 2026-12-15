# Tasks: Export to Excel from the web monthly archive (B211)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-15
(Every line traces to product spec F12, v0-acceptance "F9, F12" and the approved design
`design/web/reports-and-payroll` Monthly archive; reuses B27's `exportJobs` and B106's states. The
Months sheet and other new calls are Out of scope in `shape.md`.)

- [x] 1. Save spec documentation
- [ ] 2. Failing tests (red): `archive.test.ts` (ask, file name), `pages/archive-page.test.tsx`
      and `pages/archive-page.dom.test.tsx` (button, banners, permissions; replace the two B189
      "no Export to Excel" tests), `pages/insights-page.dom.test.tsx` stays green (This month)
- [ ] 3. `archive.ts`: `archiveExportBody`, `archiveFileName`
- [ ] 4. `hooks/use-export.ts`: move `useExport` out of `use-insights.ts` (This month unchanged)
- [ ] 5. `hooks/use-archive.ts` and `pages/archive-page.tsx`: button in the header, banner, reset
      on chip and business change
- [ ] 6. Docs: B189 acceptance line "no Export to Excel" and shape Out of scope point here
- [ ] 7. `pnpm verify` green, reviewers (code-reviewer, spec-verifier, security-reviewer), retro,
      PR ready
