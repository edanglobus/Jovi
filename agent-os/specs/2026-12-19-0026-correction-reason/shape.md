# Shape: owner types why an amount changed (B259)

## Scope

B240 (#380) left the correction reason out: "the API keeps no reason (B17 left it out) and the
tech has no place to read it. Store it on the correction entry and show it on the tech's line?"
B259 says yes: the owner types a reason with the new amount, the API keeps it on the correction
line (`ledger.entries`), and every read of the tech's lines answers it. Design (approved
2026-12-18): `design/web/new-team-actions-job-money-insights-and-log-in-web/jobs-job-drawer-correct-amount.png`
(Figma `212:10152`): under New amount a "Reason" box, hint "Dani sees this reason."

## Routes (contract in `packages/shared/src/contract/`)

Contract pieces are written now (`MAX_CORRECTION_REASON`, `correctionReasonSchema` in
`jobs.ts`, exported). The red step wires them into the two routes below and runs
`pnpm contract`: changing a served route now would break the drift test before the tests exist.

| id                  | method, path                           | change                                       |
| ------------------- | -------------------------------------- | -------------------------------------------- |
| `correctJobAmount`  | POST `/v1/jobs/{jobId}/correct-amount` | body `reason: correctionReasonSchema` (must) |
| `listLedgerEntries` | GET `/v1/ledger-entries`               | each entry `reason: string \| null`          |

- `correctJobAmount` body: `reason`, trimmed, 1 to 300 characters. Missing, blank or longer:
  400 `validation_failed` (add the case to its errors' `when`). Answer unchanged. The reason is
  part of the request, so the same `Idempotency-Key` with another reason is 409
  `idempotency_key_reused` (the idempotency rule as it is)
- `ledgerEntrySchema` gets `reason: z.string().nullable()` ("Why the owner corrected the amount;
  null on a job line"), so every answer with entries carries it (`listLedgerEntries`, a
  settlement's entries)

## Database (migration `20261219090000_correction_reason.sql`)

- `ledger.entries.reason text` (null). Check: null, or `kind = 'correction'` and 1 to 300
  characters with no outer spaces. The table stays append-only (adding a column changes no row)
- Audit: `('ledger.entries', 'reason', personal true)`: free text the owner typed (ADR 0011, as
  `dispatch.hand_backs.reason`)
- `ledger.record_job_correction(business, tech, job, cents, reason text)` replaces the 4-argument
  one (dropped; only `jobs.correct_amount` calls it). Granted to no one
- `jobs.correct_amount(business, job, money jsonb)`: same signature (the closed-money lock names
  it by signature), reads `money ->> 'reason'`, refuses a missing, blank or too long reason
  (`22023`) before any change, and writes the trimmed reason on the correction entry. Grants as
  before
- `ledger.entry_answer` adds `reason`. `ledger.entries_page` and the settlement reads use it, so
  they answer it with no other change

## API

- `CorrectAmountInput.reason`; the use case passes it to the repo, which sends it in the
  `money` json of `jobs.correct_amount`. The ledger repos map `reason` into `LedgerEntry`

## Web (`apps/web/src/features/jobs`)

- Under New amount: "Reason" box (`maxLength` 300), hint "<tech> sees this reason." (`t()`)
- Save correction on only with a valid new amount and a reason that is not blank
- Save sends the trimmed reason. One `Idempotency-Key` per amount and reason: a retry of the
  same pair reuses it, a change of either gets a new one. After a save the reason clears too
- Logic in `correction.ts` (pure, tested), state in `hooks/use-correction.ts`

## Decisions (autopilot, small and reversible)

- **Must have a reason**: like a cancel and a hand-back reason (1 to 300, trimmed), and the
  design shows the box with no "optional". The web is the only caller of `correctJobAmount`
- **Stored on the entry**, not in a new table: "stored with the correction line" (B259), one
  read for the tech's lines. A correction that moves nothing (difference 0) writes no entry, so
  its reason is not kept (there is no line to show it on)
- **Carried in `money`**: `jobs.correct_amount` keeps its signature, so the closed-money lock
  (`jobs.lock_closed_money`) needs no change
- **Not erased** on a customer deletion request: like hand-back reasons, the line is
  append-only; the audit log keeps only "changed" (ADR 0011)

## Touches

`packages/shared/src/contract` (jobs, ledger), `apps/api/src/modules/jobs` (correct amount),
`apps/api/src/modules/ledger` (entry rows), `apps/web/src/features/jobs` (correction cards),
`apps/web/src/i18n`, `supabase/migrations` (20261219090000), `supabase/tests`. Tables:
`ledger.entries` (new column `reason`), `audit.columns` (one row).
