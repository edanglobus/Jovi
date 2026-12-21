# References for B303

- Backlog B303 (needs B173), B302 (the phone twin), B304 (instant limit, after both)
- API spec B173 `../2026-12-20-1910-large-export-queue` (Out of scope row (2): this item)
- Product spec F12 (background export, short-lived signed link), F17 / 286 (in-app notification
  center), 8 (`exports` 7 days); v0-acceptance F9/F12 (the file holds exactly the filtered list),
  F17 (every notification shows in the center)
- Web specs: B106 This month export, B211 `../2026-12-15-1700-archive-export`, B213, B217
  `../2026-12-15-1726-export-business-change`
- Code: `apps/web/src/features/insights/hooks/use-export.ts`, `insights.ts` (`exportBanner`),
  `archive.ts`, `download.ts`, `features/shell/components/AppShell.tsx`,
  `packages/shared/src/contract/analytics.ts` (`queueJobsExport`, `getExport`),
  `messaging.ts` (`listNotifications`, `readNotification`, `exportId`)
- Design: `design/web/new-job-type-share-big-exports-and-past-members-web/` (253:13033,
  254:12789), `design/web/new-communication-and-system-web/notifications-panel-open.png`
  (161:8593, the bell)
