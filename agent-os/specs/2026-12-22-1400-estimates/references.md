# References for B332

- Backlog rows B332, B333 (approve page and email), B334 (screens), B335 (invoice)
- `agent-os/product/reference/product-spec.md` F16; `roadmap.md` V0 "Release basics"
- `design/v4/v0-release/README.md`: `phone-estimate`, `web-estimate`, `email-estimate`,
  `customer-approve-estimate`
- Close job rights and own-job rule: `supabase/migrations/20261214040000_close_job.sql`, spec
  `2026-12-14-0400-close-job`
- Number per business: `20261215062000_job_number.sql`, spec `2026-12-15-0552-job-number`
- Quoted price: `jobs.jobs.quoted_price_cents`, `MAX_QUOTED_PRICE_CENTS`
- Erase: `jobs.erase_customer_details` (latest in `20261215114000_offer_area.sql`)
- Outbox: spec `2026-12-15-0450-event-outbox`; receipt trigger pattern (B126)
