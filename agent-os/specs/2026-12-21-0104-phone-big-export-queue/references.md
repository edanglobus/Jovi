# References for B302

- Backlog B302 (needs B173), B303 the web twin (PR #549, `../2026-12-21-0026-web-big-export-queue`),
  B304 (instant limit, after both), needs-edan issue #551
- API spec B173 `../2026-12-20-1910-large-export-queue` (Out of scope row 1: this item)
- Product spec F12 (background export, short-lived signed link), F17 / 286 (in-app notification
  center), 8 (`exports` 7 days); v0-acceptance F12, F17
- Phone specs: B27 `../2026-12-15-0200-history-export`, B71 `../2026-12-15-0800-monthly-archive`,
  B74 `../2026-12-14-2140-notification-center`
- Code: `apps/mobile/src/features/history/history.ts`, `hooks/use-export.ts`,
  `screens/MonthDetailScreen.tsx`, `features/notifications/inbox.ts`,
  `hooks/use-notifications.ts`, `features/shell/share-device.ts`,
  `packages/shared/src/contract/analytics.ts` (`queueJobsExport`, `getExport`),
  `messaging.ts` (`listNotifications`, `exportId`)
- Design: `design/mobile/new-close-photo-big-exports-invite-and-job-edits/` (251:9023, 251:9098)
