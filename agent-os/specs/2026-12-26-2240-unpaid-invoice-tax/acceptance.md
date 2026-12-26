# Acceptance: an unpaid invoice says its own tax

Each line becomes one test with the same words. Tests are written before code.

## Database: `supabase/tests/jobs_to_settle.sql`

In a business of its own, so no count or sum of the other lines moves.

- [ ] D1. Given a job with 8% tax whose unpaid invoice has 5%, when the jobs to settle are read, then the invoice has its own tax, the job keeps its own, and the amount and the customers' total are the invoice's total
- [ ] D2. Given an unpaid invoice without a rate on a taxed job, then the invoice's tax is 0
- [ ] D3. Given a sent version, a newer sent version with another rate and a draft after it, then the tax is the newest sent version's

## API: `apps/api/src/modules/ledger/adapters/http/jobs-to-settle.routes.test.ts`

- [ ] A1. Given the database answers an invoice with a tax, 0, null or without the field, when the list opens, then `invoice.taxCents` is the same, and left out when it was

## API with the database: `apps/api/src/modules/ledger/adapters/http/jobs-to-settle.routes.db.test.ts`

- [ ] A2. Given a $100 job closed with 8% tax and its invoice sent with 5%, when the owner opens the list, then the customer's line has `cents` 10500 and `invoice.taxCents` 500, and the tech's line has `taxCents` 800

## Web words: `apps/web/src/features/money/jobs-to-settle.test.ts`

- [ ] W1. Given an unpaid invoice with $5.00 tax on a job with $8.00, then its row says "Invoice 1042 · includes $5.00 tax", asks for the wide column, and the amount is as before
- [ ] W2. Given an unpaid invoice whose `taxCents` is 0 or left out, also on a taxed job, then its row says only "Invoice 1042"

## Web page: `apps/web/src/features/money/jobs-to-settle.dom.test.tsx`

- [ ] W3. Given a taxed job open with the tech and with the customer, when the list opens, then the tech's row names the job's tax and the customer's row the invoice's

## Permissions

- [ ] P1. Given a caller without `job.view_all`, when they read the jobs to settle, then the invoice's tax is null and its number, days and amount are as before (`supabase/tests/jobs_to_settle.sql`)
- [ ] P2. Given a caller without `job.close`, when they read the jobs to settle, then there is no invoice and no invoice tax, also on a job open with its tech (`supabase/tests/jobs_to_settle.sql`)
- [ ] P3. Given the owner of business B, when they ask for A's jobs to settle, then the answer is not found, and their own list has no invoice tax of A (`supabase/tests/jobs_to_settle.sql`)
- [ ] P4. Given an invoice whose `taxCents` is null, then its row says only "Invoice 1042" (`apps/web/src/features/money/jobs-to-settle.test.ts`)

Already tested, and must stay green unchanged: no API or app role can call `documents.unpaid_sent`, and Today's unpaid and
Insights' unpaid days are as before (`supabase/tests/unpaid_waiting.sql`); without `balance.view_all` 403
(`jobs-to-settle.routes.test.ts`); B738's W10 to W12, W15 and W16.

## Out of scope

- The phone's Money and settle-up lines (B739)
- The tax in the customers' total, in Jobs' Unpaid filter, Today or Insights
- The invoice itself, its PDF and its email: they show their tax already
