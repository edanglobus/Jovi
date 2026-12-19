# References for B76

- `apps/api/src/platform/events.ts`: today's in-memory bus and the `EventBus` port
- `apps/api/src/modules/dispatch/application/offers.ts`: `sendOffers` publishes `OffersSent`
- `apps/api/src/modules/messaging/application/send.ts`: `notifyOffers` (idempotent by the database)
- `apps/api/src/platform/idempotency.ts` and migration `20261214040000_close_job.sql`: a platform table reached only through definer functions in the caller's transaction
- `specs/2026-12-14-0900-notifications` (B21), `specs/2026-12-15-0059-idempotency-cleanup` (B68, pg_cron pattern for later cleanup)
