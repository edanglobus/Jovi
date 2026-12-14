# Shape: Ledger and balance (B17)

## Scope

F5: a tech's balance is the sum of their ledger entries (since the last settlement, which is B18),
computed on read and never stored. The owner sees every tech's balance and lines; a tech sees
the same numbers, only their own (8.6 "Balances and settlements": owner yes, tech own only,
view). F4: the owner may change a closed job's amount; the change writes a new `correction`
entry and an audit log row, never an edit. `ledger.entries` is already append-only in the
database (B16); this item locks a closed job's money too.

## Routes

| Method | Path                              | Access                          | Errors                                                                                                                                                       |
| ------ | --------------------------------- | ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| GET    | `/v1/balances`                    | `balance.view_own`              | 400 `validation_failed`, 403 `permission_denied`, 404 `not_found`                                                                                            |
| GET    | `/v1/ledger-entries`              | `balance.view_own`              | 400 `validation_failed`, 403 `permission_denied`, 404 `not_found`                                                                                            |
| POST   | `/v1/jobs/{jobId}/correct-amount` | `job.change_amount_after_close` | 400 `validation_failed`, 400 `idempotency_key_required`, 403 `permission_denied`, 404 `not_found`, 409 `illegal_status_change`, 409 `idempotency_key_reused` |

- `listBalances`: query `businessId`. Answer 200 `{ balances: [{ techId, balanceCents }] }`,
  positive when the business owes the tech. Not paged: one row per tech of one business
- `listLedgerEntries`: query `businessId`, `techId`, `limit`, `cursor`. Answer 200
  `pageOf(ledgerEntry)`, newest first; a ledger entry is `id`, `techId`, `jobId`, `kind` (`job`
  or `correction`), `cents`, `createdBy`, `createdAt`. A bad cursor is 400 `validation_failed`
- `correctJobAmount`: header `Idempotency-Key`; body `businessId`, `amountCents`
  (0-10,000,000). Answer 200 `{ job, close, correctionCents }`: the close answer of B16 with the
  new amount and shares, and the cents of the new correction entry (0 when nothing changed)

## Decisions (autopilot, small and reversible)

- **A new action `balance.view_own`** ("see your own balance and lines"). Techs and owners hold
  it; the owner also holds `balance.view_all`. Checks stay on actions, not roles
  (`identity.create_business` now gives it to new tech roles; existing owner and technician
  roles get it in the migration, checked by hand: pgTAP fixtures come after migrations)
- **Who shows in balances**: the owner (`balance.view_all`) gets one row per tech with at least
  one entry in the business; anyone else gets exactly their own row, 0 when they have none. Names
  come from the team list, so this answer has none
- **Lines of another tech**: without `balance.view_all` the answer is 404, as for any row the
  caller may not see
- **Balance since the last settlement**: settlements are B18, so for now every entry counts. The
  sum and the lines are read in one function, so B18 changes one place
- **Correction = new split, one entry for the difference.** The API splits the new amount with
  the job's saved percent, parts and payer (`splitPartLines`, `balanceChange`), the database
  checks the shares and the move like close does, saves the new amount and shares on the job (the
  audit log keeps before and after), and writes one `correction` entry of the new move minus the
  job's moves so far. A zero difference (the same amount) writes nothing and answers 0
- **A deleted done job's entries still count**: the ledger is append-only, so deleting a job
  never takes money out of a balance. Its amount can't be corrected while it is deleted
- **Only done jobs.** A canceled job has no money, so a correction is 409
  `illegal_status_change`; so is any job not closed. Locking a settled job is B18
- **Close answer**: `balanceChangeCents` is now the job's move plus its corrections, so it
  always matches the job's amount and shares
- **Closed money is locked**: a trigger refuses any change to a closed job's money, closer, time
  or reason, except amount and shares inside `jobs.correct_amount`. Part lines are never updated.
  The flag only works for the role that owns `jobs.correct_amount`, so `service_role` can't set
  it by hand. Part lines are never updated or deleted
- **The ledger door** `ledger.record_job_correction` is granted to no one; only
  `jobs.correct_amount` calls it, in the same transaction (like `record_job_close`)

## Out of scope

- Settlements, "Close week", locking settled jobs (B18); the screens (B19)
- Changing parts, method or payer after close; a reason on the correction
- A tech asking the owner for a fix (8.6 "asks for a fix"): B69
- Names in the balance answer; live techs with no entries in the owner's list
