# Shape: optional customer email at create job and close (B124)

## Scope

Backlog B124 (ADR 0020 point 5, product spec F6: "only when the customer gave an email (optional
field at create and close)"). The person who creates a job, and the person who closes it done,
may give the customer's email. It is saved on the customer (`customers.customers.email`) and shown
on the customer card. No email is sent here (B123 port, B125 consent and unsubscribe, receipt and
review rows later). No screen: B133 adds the field to the create job and close screens.

## Contract

No new route; two bodies and one answer change. `pnpm contract` regenerates `openapi.yaml`.

- `packages/shared/src/contract/customers.ts`: one `customerEmailSchema` (trimmed, lower case,
  at most 254 characters, must be an email: `z.email()`), exported for both routes.
  `customerSchema` gains `email: string | null` ("null when the customer gave none"). It flows to
  `lookupCustomer`, `getCustomer` and the `createJob` answer's `customer` (all `customer.view`).
  `customerLookupSchema` extends it, so lookup carries it too. `jobContactSchema` (the tech's
  view) and `customerListItemSchema` do not change
- `packages/shared/src/contract/jobs.ts`:
  - `createJob` body: `customerEmail: customerEmailSchema.optional()`
  - `closeJob` body, `result: "done"` branch only: `customerEmail: customerEmailSchema.optional()`
  - Errors: the existing `400 validation_failed` (path `customerEmail`); no new code. The close
    `when` text gains "or customerEmail is not an email"
- Like B185, the answer change lands with green (a required `email` key fails the pre-commit
  typecheck until `customerRow` maps it); the two body fields may land with the red tests

## Database (`supabase/migrations/20261215181000_customer_email.sql`)

- `customers.customers` gains `email text`, then the named check `customers_email_check`
  (`not valid`): `email = lower(btrim(email))`, length 3 to 254, one `@` with text on both sides
  (the API checks the full shape, ASCII only, so the database never refuses what it takes).
  `20261215181100_validate_customer_email.sql` validates it (lock-safety rule). `audit.columns` row `('customers.customers', 'email', true)`: personal, written as
  `"changed"` (ADR 0011)
- `customers.answer` (create or replace) adds `'email', saved.email`. Every reader (find by
  phone, by id, save for job) answers it with no other change
- `customers.set_email(business, customer, email)`: door of customers, definer, granted to no one.
  Sets the email of a live customer; a null email changes nothing
- `jobs.save_customer_email(business, job, email)`: definer, granted to `jovi_api` only. Finds the
  live job and its `customer_id`, then calls `customers.set_email`. Allowed when the caller holds
  `job.create` (the create path) or closed this job done within 24 h (`closed_by = auth.uid()`,
  status `done`, `closed_at` within `TECH_CONTACT_HOURS`: the close path, owner or tech). Else
  raises `insufficient_privilege`. Answers `{outcome: saved, customer: customers.answer}` with
  `customer.view`, `{outcome: saved}` without it, or `{outcome: not_found}`. The repos never
  expect `not_found` (the job was saved or closed in the same transaction): they log a warn
  with no personal data and go on, the email being optional
- `customers.erase` (create or replace, same body) also sets `email = null`, in the one update,
  so its audit row shows email "changed" too. A stored close answer holds no email (the key keeps
  a hash of the body, not the body), so `platform.forget_answers` needs no change

Why a separate call and not a new `create_job` / `close_job` parameter: both functions are long
and PR #308 (B108) works in the jobs cancel code. The repos already run follow-up calls in the
same transaction (`savePlace` after create), so this stays additive.

## API

- `modules/jobs/adapters/db/jobs.repo.ts` `create`: after `created`, when `customerEmail` is
  given, `select jobs.save_customer_email(...)` in the same transaction (like `savePlace`). The
  answer's `customer` (when not null: the caller sees customers) is the saved one, with the email.
  A replay (`existing`) saves nothing again, like the place
- `modules/jobs/adapters/db/job-close.repo.ts`: after `jobs.close_job` answers `closed` for a done
  close with `customerEmail`, the same call inside `onceOnly`, so a retry with the same key writes
  nothing again. The close answer does not change (no customer in it)
- `application/create-job.ts`, `close-job.ts`, `ports.ts`: pass `customerEmail` through. No new
  rule in the application: the contract checks the shape
- `modules/customers/adapters/db/customers.repo.ts`: `customerFields` and `toCustomer` map `email`
- No change to the cancel route or `job-cancel.*` (PR #308)

## Decisions (autopilot, small and reversible)

- A given email replaces the saved one; leaving it out keeps it (the same rule as the name, B09).
  No way to clear it here: erase (B59) clears it, unsubscribe (B125) stops mail
- Saved lower case: one address, one customer, and B125's suppression list matches it simply
- Only on a done close: a customer canceled close sends no receipt or review (F6)
- Shown on the customer card (`getCustomer`) and lookup; not on the list row (no design asks)

## Out of scope

- Sending any email, consent text, unsubscribe (B123, B125, receipt and review rows)
- Screens (B133), the web customer card
- Whether the tech sees the saved email on the close screen (to check or fill it): today the tech
  sees only name and phone (8.6). Question for Edan, before B133
- Search by email, email on the customers list row, editing the email from the customer card
- Email on a customer canceled close
