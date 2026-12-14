# Shape: Weekly settlement (B18)

## Scope

F5: the owner's "Close week" for one tech writes a `settlement` that takes every ledger entry of
that tech not yet settled, records their sum as the amount paid, and so resets the balance to 0.
The settled entries' jobs are locked from change (no more corrections). An old settlement opens
read-only with its entries. 8.6: the owner manages settlements (`settlement.manage`); a tech sees
their own (`balance.view_own`), view only.

## Routes

| Method | Path                             | Access              | Errors                                                                                                                                                   |
| ------ | -------------------------------- | ------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| POST   | `/v1/settlements`                | `settlement.manage` | 400 `validation_failed`, 400 `idempotency_key_required`, 403 `permission_denied`, 404 `not_found`, 409 `nothing_to_settle`, 409 `idempotency_key_reused` |
| GET    | `/v1/settlements`                | `balance.view_own`  | 400 `validation_failed`, 403 `permission_denied`, 404 `not_found`                                                                                        |
| GET    | `/v1/settlements/{settlementId}` | `balance.view_own`  | 400 `validation_failed`, 403 `permission_denied`, 404 `not_found`                                                                                        |

- `closeSettlement`: header `Idempotency-Key`; body `businessId`, `techId`. Answer 201
  `{ settlement }`: `id`, `businessId`, `techId`, `amountCents` (from the tech's side: positive,
  the business paid the tech), `entryCount`, `closedAt`, `closedBy`
- `listSettlements`: query `businessId`, `techId`, `limit`, `cursor`. Answer `pageOf(settlement)`,
  newest first. Another tech's settlements without `balance.view_all` are 404
- `getSettlement`: query `businessId`. Answer `{ settlement, entries }` (the ledger entries it
  settled, newest first). Another tech's settlement without `balance.view_all` is 404

## Decisions (autopilot, small and reversible)

- **Which entries a settlement takes**: exactly the tech's entries that no settlement holds yet,
  listed in `ledger.settlement_entries` (one row per entry, an entry settles once). Not a time
  cutoff: an entry from a close still in flight, not yet committed, stays for the next week. Two
  "Close week" taps at once wait on a lock per tech; the second finds nothing new
- **Balance and lines = what is not settled yet.** `ledger.balances` and `ledger.entries_page`
  (B17) now count and list only unsettled entries, so "Close week" resets both to 0 / empty. A
  settled tech stays in the owner's list at 0
- **Close week and corrections wait for each other** on one lock per tech
  (`ledger.lock_tech_week`), so a correction never lands on a job its week just settled
- **Nothing to settle**: no unsettled entries (or a tech who has none in this business) is 409
  `nothing_to_settle` (entries summing to 0
  still settle: the jobs get locked)
- **Locks its jobs**: a job with a settled entry can't be corrected: 409 `job_settled` on
  `POST /v1/jobs/{jobId}/correct-amount`. The product spec also says "fixes are new correction
  moves" (F12); a fix after settlement is a later decision, so for now it is refused
- **Read-only**: `ledger.settlements` and `ledger.settlement_entries` are append-only for every
  role (grants and triggers, like `ledger.entries`); no route changes a settlement
- **The amount paid** is the sum of the settled entries; how it was paid (cash, Zelle) is not
  asked by V0, so it is not stored
- **Audit**: settlements and their entries go through `audit.capture_change`; nothing is personal

## Out of scope

- The screens (B19), Excel export of a settlement (B27), the monthly archive (F12)
- Undoing a settlement; how the payment was made
- Fixes after settlement as new correction moves (F12): B70. Monthly archive and export per
  settlement (F12): B71
- The `SettlementClosed` event: no module listens yet (the event bus comes with its first
  listener). The period start is the previous settlement's `closedAt`, not stored
