# References for B173

- Backlog B173 (needs B27, B170, B172); `agent-os/product/scale-1000.md` (B172/B173 row, shared
  rules: private buckets, short read links, ids-only queue jobs)
- Product spec F12 (export as a background job, Storage, short-lived signed link), 8 (`exports`
  bucket, 7 days), 8.6 (export: owner and dispatcher yes, tech own only; audit of exports);
  v0-acceptance F9/F12 (the file holds exactly the filtered jobs, totals match)
- Specs: B27 `../2026-12-15-0200-history-export`, B193 `../2026-12-15-1130-export-tech-summary`,
  `../2026-12-19-0230-export-audit-doors`, B172 `../2026-12-15-1030-job-queue`, B200
  `../2026-12-15-1735-queue-hardening`, B224 `../2026-12-15-2110-queue-kinds-table`, B225
  `../2026-12-15-2320-queue-requester-check`, B170 `../2026-12-15-1030-storage-base`, B174
  `../2026-12-18-2311-storage-nightly-cleanup`, B294 `../2026-12-20-1800-evening-summary`
- Code: `apps/api/src/modules/analytics/application/export-jobs.ts` (`readList`, sheets),
  `apps/api/src/platform/queue.ts`, `apps/api/src/integrations/storage/port.ts`
  (`StorageRemover` pattern), `apps/api/src/modules/messaging/application/send.ts`
  (`pushSaved`), `packages/shared/src/contract/analytics.ts`, `messaging.ts`
- Migrations: `20261215103200_files_attachments.sql` (buckets), `20261220174200_storage_cleanup.sql`,
  `20261218233000_new_device_login.sql` (`messaging.record`, `is_category`, NotificationSaved),
  `20261219130000` (export audit doors), `20261215232000_queue_requester_check.sql`
- Design: `design/mobile/states-history-and-export/` (Export to Excel states; no queued state)
