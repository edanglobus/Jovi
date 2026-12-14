# Shape: Close job (B16)

## Scope

F4: the person doing a job closes it, from its arrived status, with the amount the customer paid,
the part lines (name, quantity, cost, who paid), the payment method and who received the money.
The API splits the money (B01, B32) and writes one ledger move for the tech in the same
transaction. Or the job closes as "Customer canceled" with a reason and no money moves. The first
money route also brings the idempotency key store (`standards/api/http-contract.md`).

## Routes

| Method | Path                     | Access      | Errors                                                                                                                                                       |
| ------ | ------------------------ | ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| POST   | `/v1/jobs/{jobId}/close` | `job.close` | 400 `validation_failed`, 400 `idempotency_key_required`, 403 `permission_denied`, 404 `not_found`, 409 `illegal_status_change`, 409 `idempotency_key_reused` |

- Header `Idempotency-Key` (UUID, new per action, same on retry)
- Body, by `result`:
  - `done`: `businessId`, `amountCents` (0-10,000,000), `parts` (0-50 lines of `name` 1-100,
    `quantity` 1-999, `costCents` 0-10,000,000 for the line, `paidBy` `tech` or `business`;
    default none), `paymentMethod` (`cash`, `card`, `check`, `zelle`, `venmo`), `paidTo?`
    (`tech` or `business`; default from the method)
  - `customer_canceled`: `businessId`, `cancelReason` (1-300)
- Answer 200: `job` (status `done` or `canceled`) and `close`: `result`, `closedAt`, `closedBy`,
  `cancelReason`, and `money` (null when canceled): `amountCents`, `parts`, `partsCents`,
  `paymentMethod`, `paidTo`, `techPercent`, `techShareCents`, `businessShareCents`,
  `balanceChangeCents` (positive: the business owes the tech)

## Decisions (autopilot, small and reversible)

- **One close route, two results.** F4 puts "Customer canceled" on the same close screen as done,
  so both are `job.close` for the person doing the job. The owner's own "Cancel job" (8.6,
  `job.cancel`) of a job nobody took yet closes its offers too, so it is its own item (B66)
- **Who closes**: the person the job is given to, or anyone who sees every job (`job.view_all`),
  both with `job.close` (8.6 "Accept, statuses, close": owner yes, tech own). Anyone else gets 404
- **When**: done only from `arrived` (the legal order, B14). Customer canceled from `accepted`,
  `on_the_way` or `arrived`, so a job given to someone. Anything else is 409
  `illegal_status_change`; a job closed once can't be closed again (a retry with the same key
  gets the first answer)
- **The API splits, the database keeps it.** The use case reads the job and the percents with
  the job row locked, then splits with the ledger module's `splitJob` (B01, B32) and writes. The
  percent is the tech's membership percent, else the business default, else 35
  (`DEFAULT_TECH_PERCENT`). A job's own percent is B65. The database checks that the shares add up to the amount and that the
  ledger move matches the shares and who was paid. It takes the percent from the API: the API
  read it from the locked job a moment before. Part names are not personal (a part, not a
  person); the cancel reason is. Locking a closed job's money against later definer functions
  comes with the owner's correction (B17)
- **Part lines each have a payer** (glossary "Part line"). Each payer gets their parts back
  before the split: `splitPartLines` in the ledger domain, built on `splitJob`
- **Who received the money**: `paidTo` defaults to the business for card and to the tech for
  cash, check, Zelle and Venmo (issue #6, `defaultPaidTo` in `@jovi/shared`, so the app's picker
  starts the same way); the caller may switch it
- **The ledger move is written in the same transaction** through the ledger module's door
  `ledger.record_job_close` (like create job calls `customers.save_for_job`), never through an
  event: money must not be lost between two commits. One `job` move per job, signed from the
  tech's side (`balanceChange`): the business owes the tech when positive. A zero move is
  written too, so every closed job shows in the tech's lines. `JobClosed` goes through the outbox
  with its first listener (B21, B26)
- **`ledger.entries` is append-only** for every role (grants and a trigger, like `audit.log`).
  It is readable by whoever sees every balance (`balance.view_all`) and by the tech for their own
  lines (8.6), only in their businesses. Reading balances is B17
- **Idempotency keys** (`platform.idempotency_keys`): scoped by business and the caller. The key
  is claimed in the same transaction as the close: a repeat gets the first answer, the same key
  with another request is 409 `idempotency_key_reused`, two sends at once wait for each other on
  the key's unique index. A failed action (404, 409) keeps no key, so the caller can fix and
  retry. The request is a SHA-256 of the route, path params and parsed body. The stored answer
  can hold personal data, so it is personal in the audit. A key answers for 24 hours; after that
  it is spent (`reused`), so an old answer with a customer's address never comes back. Deleting
  old keys is B68
- **Money columns are `bigint` cents** (`standards/database/money-and-time.md`). Amounts and
  shares are not personal, so the audit log keeps their before and after. The cancel reason is
  free text that may name the customer: personal
- **Parts above the amount close without a confirm flag for now**: the flag is B35 (done:
  `confirmPartsAboveAmount`, spec `2026-12-14-1230-close-confirm-parts`). A tech can't
  change the amount after close, because the job is final; the owner's correction move is B17

## Out of scope

- The close photo (B67), a job's own percent (B65), the owner's cancel of an untaken job (B66)
- Parts above the amount needing a confirm flag (B35)
- Balance and lines, owner correction (B17); settlement locking closed jobs (B18)
- The close screen (B19), offline close (B28), receipt and review SMS (B30), month totals (B26)
