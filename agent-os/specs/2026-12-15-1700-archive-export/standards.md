# Standards for B211

- `global/reuse.md`: reuse `exportJobs` (B27), `ExportButton`, `exportBanner`, `mayExport`,
  `downloadFile`, `monthBounds`, `insights.fileName`; share `useExport` instead of copying it
- `global/encapsulation.md`: everything inside `features/insights`; `@jovi/shared` through its door
- `web/app.md`: logic in `archive.ts`, page with `renderToString`, words in `src/i18n/en.ts`
- `database/money-and-time.md`: year bounds in the business time zone, sent as UTC; cents only
- `security/permissions.md`: button by actions (`export.run`, `job.view_all`), the API decides
- `testing/tdd.md`: Given/When/Then names, tests next to code
