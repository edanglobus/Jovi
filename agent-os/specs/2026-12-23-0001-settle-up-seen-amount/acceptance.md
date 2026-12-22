# Acceptance: settle up checks the amount seen (B441)

Each line becomes one test with the same words. Sources: `reference/v0-acceptance.md` F5 (balance =
sum of ledger moves since the last settlement; "Close week" creates a settlement and resets the
balance) and Security (per business, ADR 0010); `reference/product-spec.md` F5 ("Close week records
the payment and resets") and 8.6 (Balances and settlements). A settlement records the payment that
was made, so it must be the amount the person confirmed.

## Database (pgTAP, `supabase/tests/settlement.sql`)

- [x] Given a tech at -8900, when the week is closed with seen -8900, then it is settled for -8900 and the balance is 0
- [x] Given a tech at -8900, when the week is closed with seen -5400, then the answer is `balance_changed`, no settlement or settlement entry is written and the balance stays -8900
- [x] Given a tech at -8900, when the week is closed with seen 8900 (the other sign), then the answer is `balance_changed`
- [x] Given a tech at -8900, when the week is closed with seen 0, then the answer is `balance_changed`
- [x] Given open lines that add up to 0, when the week is closed with seen 0, then it is settled for 0
- [x] Given a tech with no open lines, when the week is closed with any seen amount, then the answer is `nothing_to_settle`
- [x] Given no seen amount, when the week is closed, then the live balance is settled as before
- [x] Given `ledger.close_settlement` with its new argument, when the grants are read, then only `jovi_api` may run it and the two-argument function is gone

## API (`settlements.routes.test.ts`)

- [x] Given `seenBalanceCents` equal to the balance, when the owner posts a settlement, then they get 201 and that amount reached the database function
- [x] Given a balance that changed, when the owner posts the amount they saw, then they get 409 `balance_changed` and the error has no amount
- [x] Given no `seenBalanceCents` (an older phone build), when posted, then they get 201 as before
- [x] Given `seenBalanceCents` that is not a whole number, when posted, then they get 400 `validation_failed` and nothing is settled

## Repeats and races (real Postgres, `settlements.routes.db.test.ts`)

- [x] Given a settled week, when the same key and amount are sent again, then the first settlement is answered again, also when a new job closed since, and there is one settlement
- [x] Given a settled week, when the same key is sent with another amount, then they get 409 `idempotency_key_reused` and there is one settlement
- [x] Given a refused settlement, when the same key is sent with the live balance, then it is settled (a refusal keeps no key)
- [x] Given the owner saw the balance, when a job closes before they confirm, then they get 409 `balance_changed` and every line stays open
- [x] Given a correction of the tech's job holds the week lock, when the owner confirms the old amount, then the settlement waits, answers 409 `balance_changed` once the correction is saved, and settles nothing
- [x] Given a job close that is not committed yet, when the owner confirms the amount they saw, then the week is settled for that amount and the new job's line stays open
- [x] Given two owners confirm the same amount at once with their own keys, when both are answered, then one gets 201, the other 409 `nothing_to_settle`, and there is one settlement

## Phone (`apps/mobile/src/features/money`)

- [x] Given Dani owes $416.50, when the owner confirms, then `closeSettlement` is sent with `seenBalanceCents` -41650
- [x] Given the open dialog, when the balance is read again with another amount, then the dialog keeps the amount it opened with and Confirm sends that one
- [x] Given a confirm that failed, when the owner taps Try again, then the same Idempotency-Key and the same amount are sent
- [x] Given 409 `balance_changed`, when the owner confirms, then the dialog closes, balances and lines are read again, and it reads "The balance changed, so this didn't go through. Check the amount and try again."
- [x] Given a refused settlement, when the owner opens Close week again, then the dialog has the new amount and Confirm sends it with a new Idempotency-Key

## Web (`apps/web/src/features/money`)

- [x] Given Dani owes $416.50, when Mark as received is pressed, then `closeSettlement` is sent with `seenBalanceCents` -41650
- [x] Given the open confirm step, when the balances are read again with another amount, then the step keeps the amount it opened with and Confirm sends that one
- [x] Given a confirm that failed, when Try again is pressed, then the same Idempotency-Key and the same amount are sent
- [x] Given 409 `balance_changed`, when the owner confirms, then the step closes, the drawer shows the new balance and lines, and it reads "The balance changed, so this didn't go through. Check the amount and try again."
- [x] Given a refused settlement, when Close week is pressed again, then the step has the new amount and Confirm sends it with a new Idempotency-Key
- [x] Given Dani's step was closed while it sent, when 409 `balance_changed` arrives, then the page's "Couldn't complete settlement" banner names Dani and another tech's open step is not touched
- [x] Given Dani's step was opened again with a new amount while the first still sends, when the first fails, then the step shows the first amount and Try again sends that amount with the first Idempotency-Key
- [x] Given `/money?settle=<techId>`, when its confirm step opens and the owner confirms, then the amount shown is the one sent

## Permissions

- [x] Given a tech, when they post a settlement with an amount, right or wrong, then they get 403 and never `balance_changed`
- [x] Given business A's owner, when they post a settlement with an amount in business B, then they get 404
- [x] Given a caller without `settlement.manage`, when the database function is called with a seen amount, then the database refuses before it compares

## Out of scope

- Making `seenBalanceCents` required (needs a minimum app version or `/v2`)
- Partial settlements: V0 settles the whole balance
- Showing the lines that came in between, or the difference
- `onceAsCaller` for settlements (a removed member's repeat answers 403 today)
