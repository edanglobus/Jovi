# Shape: Erase a customer's cancel reason (B161)

## Scope

B59 (`customers.erase`) clears the customer's phone, name and last address and, through
`jobs.erase_customer_details`, their jobs' address, notes and custom fields. A canceled job's
`cancel_reason` stayed: ADR 0011 marks it personal (free text that may name the customer), but
`jobs.lock_closed_money` refuses any change to it on a done or canceled job. This item clears it
too, in the same erase, and keeps the lock for every other path.

Where it is written: `jobs.cancel_job` (B66 owner cancel, `20261214142000_cancel_job.sql`) and
`jobs.close_job` result `customer_canceled` (`20261214040000_close_job.sql`). It is read back in
`jobs.job_answer` / `jobs.close_answer` (contract `cancelReason`, nullable). No search text,
notification or event copies it. `audit.columns` already lists it as personal: no change there.

## Database (one new migration, no table change)

- `create or replace jobs.lock_closed_money()`: same rules, plus one exception: `cancel_reason`
  may change **to null** when `jobs.erasing` is `on` and `current_user` is the owner of
  `jobs.erase_customer_details(uuid,uuid)` (same guard as `jobs.correcting` and
  `jobs.correct_amount`, so the service role can't pass by setting the flag). Every other locked
  column stays locked under the flag; a new non-null reason stays refused
- `create or replace jobs.erase_customer_details(business, customer)`: plpgsql now; sets
  `jobs.erasing` on for the transaction (`set_config(..., true)`), one update per job with
  `cancel_reason = null` added to address, notes, custom fields (and to the `is distinct from`
  filter, so a second erase writes nothing), then sets the flag back off. Still definer, still
  granted to no one (re-run the revoke: `create or replace` keeps grants, the test checks it)
- `customers.erase` is unchanged: it already calls the door, and `platform.forget_answers`
  already nulls every stored answer that holds the job id (the close answer holds the reason)
- One update per job, so the audit trigger writes one row naming the four columns, all "changed"

No API, contract, module or app change. `jobs.jobs` columns are not touched (B155 adds one).

## Sources

- ADR 0011; `reference/product-spec.md` 8.6; `reference/v0-acceptance.md` Security, F5
- B59 spec `../2026-12-15-0059-customer-erase/` (Out of scope line for this row)
- `supabase/migrations/20261214060000_ledger_balance.sql` (`lock_closed_money`),
  `20261215020200_customer_erase.sql`, `20261214040000_close_job.sql`, `20261214142000_cancel_job.sql`
