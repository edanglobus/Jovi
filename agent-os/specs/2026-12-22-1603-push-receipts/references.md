# References

- B73 push sender and devices: `apps/api/src/integrations/push`, `modules/messaging/adapters/db/push-tokens.repo.ts`, spec `2026-12-22-1500-real-push`
- Tokens table and no-caller functions: `supabase/migrations/20261222150000_push_tokens.sql`
- Cron plans one queue item per business (system work, no `queue_kinds` row): `20261220174200_storage_cleanup.sql`, `20261220180100_evening_summary.sql`
- Queue kind and handler to copy: `modules/messaging/application/queue-kinds.ts`, `evening-summary.ts`
- Expo docs: https://docs.expo.dev/push-notifications/sending-notifications/ (getReceipts, 1000 ids, 15 minutes, 24 hours, error codes)
