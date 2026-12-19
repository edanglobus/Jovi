# References for B128

- Issue #334; backlog B128; ADR `decisions/0020-email-first-customer-messages.md`
- `product/reference/product-spec.md` F3, F6; `reference/v0-acceptance.md` (status order)
- B125 spec `specs/2026-12-15-1950-email-unsubscribe` (footer, token, suppression)
- B14 `supabase/migrations/20261214030000_job_status.sql` (`move_status`, `job_events`)
- B76 outbox `supabase/migrations/20261215065000_event_outbox.sql`, `platform/outbox.ts`
- Code: `apps/api/src/modules/messaging/application/customer-email.ts`, `send.ts`,
  `apps/api/src/integrations/email/`
