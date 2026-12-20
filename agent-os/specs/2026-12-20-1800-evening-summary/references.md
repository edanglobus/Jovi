# References for B294

- Issue #449 (questions and Edan's answer 2026-12-20); backlog B294
- Product spec F17 (owner category "evening summary"), F7 (board, days in the business time
  zone, "Open now"), 8 (job queue for scheduled sends); v0-acceptance (stuck after 60 minutes)
- Specs: B201 `../2026-12-19-0430-scheduled-sends-queue` (queue kinds, `alert_stuck_job`
  pattern), B174 `../2026-12-18-2311-storage-nightly-cleanup` (cron adds one item per live
  business), B208 `../2026-12-18-2232-offer-push-area` (push words from the handler)
- Migrations: `20261214172000_owner_board.sql` (`jobs.board_at` day and open rules),
  `20261218233000_new_device_login.sql` (`messaging.record`, `is_category`),
  `20261219182300_stuck_job_alert.sql` (door plus `jovi_api` sender), `20261220174200_storage_cleanup.sql`
  (planner and cron), `20261214183000_offer_alert.sql` (`identity.permission_holder_ids`),
  `20261214235500_notification_titles.sql` (`identity.business_name`)
- Code: `apps/api/src/modules/messaging` (`application/send.ts` `pushAll`,
  `application/queue-kinds.ts`, `application/stuck-job-alert.ts`, `index.ts`
  `messagingQueueHandlers`), `apps/api/src/integrations/push/port.ts`, `@jovi/shared`
  `formatMoney`, `paymentMethods`, `notificationAudience`
- ADR 0018 (timed work in SQL, outside calls in the API)
