# Tasks: a waiting invoice email follows the paid mark (B693)

Status: in progress
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-26. Source: product spec F16 and
backlog row B693

- [x] 1. Spec
- [ ] 2. Red: `invoice-files.db.test.ts`, `supabase/tests/email_waits.sql`
- [ ] 3. Green: migration `20261226230000_invoice_waits_paid.sql`, one line in `email-invoice.ts`
- [ ] 4. `supabase/AGENTS.md`, `pnpm verify`, db tests of `documents` and `messaging`
