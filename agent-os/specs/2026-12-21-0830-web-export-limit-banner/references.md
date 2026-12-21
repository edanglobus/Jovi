# References for B312

- Backlog B312 (needs B304); B304 spec `../2026-12-21-0230-instant-export-limit` (Out of scope
  row 1); B303 spec `../2026-12-21-0026-web-big-export-queue` (WQ1, WQ2, WQ3, WQ6, WQ10, WQ11,
  WQ12); B173 spec `../2026-12-20-1910-large-export-queue` (LE8 same id answers the same)
- Design: `design/web/new-job-type-share-big-exports-and-past-members-web/`
  `insights-history-export-building.png` (Figma `253:13033`, "Over 2,000 jobs: queued")
- Product spec F12 (export built as a background job); v0-acceptance F12 (the file holds the
  filtered list)
- Code: `apps/web/src/features/insights/hooks/use-export.ts` (`runExport`, `isJobList`),
  `insights.ts` (`exportBanner`), `apps/web/src/i18n/en.ts` (`insights.tooLarge*`),
  `packages/shared/src/contract/analytics.ts` (`exportJobs` and `queueJobsExport` 422 texts)
