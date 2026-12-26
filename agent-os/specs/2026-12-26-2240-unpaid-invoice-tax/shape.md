# Shape: an unpaid invoice says its own tax

Backlog row B783, found by the security review of #1008 (B738). Web, Money, Jobs to settle.

## Problem

A tech's row says "Owes you · includes $8.00 tax". An unpaid invoice's row says only "Invoice 1042", because
the list has the job's tax and an invoice can have another rate. Naming the job's tax there would be wrong.

## What changes

Example: a done $100 job with 8% tax, its invoice sent with 5%.

| Row                     | Today                           | After                               |
| ----------------------- | ------------------------------- | ----------------------------------- |
| Under Customers owe you | $105.00, "Invoice 1042"         | "Invoice 1042 · includes $5.00 tax" |
| Under the tech          | "Owes you · includes $8.00 tax" | the same                            |
| An invoice without tax  | "Invoice 1042"                  | the same                            |

No amount, total, count or order changes. No new words: `money.toSettle.includesTax` and `pair` are there.

## Database

One migration, `20261228150000_unpaid_invoice_tax.sql`. Functions only, it writes no row.

- `documents.unpaid_sent(business)`: newest in `20261226160000`, plus `tax_cents bigint` last, from `documents.invoices`
  of the same sent version. A new column means drop and create, so revoke again from `public, anon, authenticated,
  service_role, jovi_api`. Its two other callers (`jobs.unpaid_waiting`, `analytics.money_to_act_on`) pick columns by name
- `ledger.jobs_to_settle(business, per_group)`: newest in `20261227170000`, `create or replace` with the same arguments and
  settings (`jit`, `plan_cache_mode`), so grants stay. `invoice` gets `tax_cents`: the invoice's own, 0 without a rate, null
  without `job.view_all`, the rule the job's `tax_cents` has. Ask the right once, not per row

## API

No new route. `getJobsToSettle` (`GET /v1/jobs-to-settle`, `balance.view_all`) answers one more optional field,
`groups[].jobs[].invoice.taxCents` (`listedTax`). An older API or database leaves it out. Error codes stay.

`apps/api/src/modules/ledger/adapters/db/jobs-to-settle.repo.ts` must map it: its schema drops keys it doesn't know. The
`documents` API folder needs no change; its database door does.

## Web

`apps/web/src/features/money/jobs-to-settle.ts`, `taxInAmount`: an invoice row uses `invoice.taxCents`, never
`job.taxCents`; a tech's row stays as it is. 0, null or left out says nothing. `saysTax` then widens the Amount column as
today. "Invoice 1042 · includes $1,008.00 tax" is longer than the text `TAX_WIDTH` was made for: look at it at 1280 and
390 px, and change the width and its comment if it is cut.

B738's W11 stays as it is: its invoices have no `taxCents`, which is an older API.

## Defaults the autopilot chose

- Say it also when the invoice's tax equals the job's: one rule, and the row reads the same as a tech's
- Without `job.view_all` the row says nothing of tax, as for the job's
