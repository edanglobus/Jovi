# Shape: Customer chip shows the last job amount (B83)

## Scope

F1 and F8 on New job. When the owner types a known customer's phone, the chip under the phone
reads "3 previous jobs, last $180": the past job count (already there, B09/B12) plus the amount
of the customer's last done job. Design: `design/mobile/owner-companion-new-job/` (New job /
Phone first, chip "3 previous jobs, last $180"). The states in `design/mobile/states-new-job/`
do not change (the chip is part of the loaded form).

## Routes

| Method | Path                   | Access                                                       | Errors (unchanged)                                                     |
| ------ | ---------------------- | ------------------------------------------------------------ | ---------------------------------------------------------------------- |
| POST   | `/v1/customers/lookup` | `customer.view` (amount only with `job.view_all`, else null) | 400 `validation_failed`, 401, 403 `permission_denied`, 404 `not_found` |

- Answer changes (additive): `{ customer: CustomerLookup | null }`, where
  `CustomerLookup = Customer & { lastJobAmountCents: int >= 0 | null }`, null when the customer
  has no done job. New schema `customerLookupSchema` (type `CustomerLookup`) in
  `packages/shared/src/contract/customers.ts`. `customerSchema` stays as it is, so create job's
  answer (jobs module) does not change
- Body, access and errors do not change

## Database

- New migration, no table change. `jobs.last_done_amount(business uuid, customer uuid) returns
  bigint`: a jobs definer function (the jobs module's door to its own table), granted to no role,
  called from customers' definer function. Answers `amount_cents` of the customer's job in that
  business with status `done`, not deleted, latest `closed_at` (ties: highest `id`), or null
- `create or replace customers.find_by_phone`: same checks and answer, plus
  `last_job_amount_cents` from `jobs.last_done_amount`. Customers never reads `jobs.jobs` itself
  (architecture rule: a module reads only its own tables)

## Decisions (autopilot, small and reversible)

- **Last done job** = latest `closed_at` among `done` jobs. Canceled jobs have no amount and are
  skipped; the count still includes them (as today)
- **Amount** = the job's `amount_cents`, read live, so a correction (B17) shows at once
- **$0** done job shows "last $0" (it is the true last amount)
- **Whole dollars show no cents** ("$180", as in the design); others show cents ("$180.50"):
  a `trimZeroCents` option on `formatMoney` in `@jovi/shared`. US English and USD (pilot is in
  the US; no currency per business exists yet)
- **Per business** (ADR 0010): the amount comes only from jobs of the business looked up in
- **No done job**: the chip shows the count alone ("2 previous jobs"); no jobs keeps "New customer"
- Chip text is a pure function in `features/new-job` (`customerChipText`), text through `t()`

## Out of scope

- Customer card screen, full history, notes, past addresses (B24, B25, B82)
- Currency per business; other locales' money format
- The amount on create job's answer or anywhere else
- Tapping the chip (its chevron opens customer history, B24/B25)
