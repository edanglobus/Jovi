# Shape: Settle up only from a fresh list (B711)

Phone Money and a tech's balance keep the last balances when a read fails, but Settle up still sends from them, and an open
check too. Jobs to settle already stops this (`2026-12-25-2330-jobs-to-settle`, B670, approved by Edan). The same rule now holds
on all three screens. No route, table or new word.

## The rule, as in Jobs to settle

- The balances are **old** when the phone is offline (`useOffline`) or their last read failed, for any reason
- Old balances stay on the screen, with "No connection. Saved 2:10 PM" or "Couldn't refresh. Saved 2:10 PM" and Try again
- While they are old, the button that opens the check is off, and so is the main button of an open check (Mark as received,
  Mark as paid, Try again). Cancel works
- The first good read turns them on again. The check keeps the amount the owner saw; if the balance moved, the API refuses with
  `balance_changed`, as today

## Where (`apps/mobile/src/features/money`)

| Part                                       | Change                                                                                     |
| ------------------------------------------ | ------------------------------------------------------------------------------------------ |
| `jobs-to-settle.ts` (`toSettleView`)       | Its saved line and `canSend` move to one helper in the feature, used by all three screens  |
| `use-owner-balances.ts`                    | Gives the saved line and `canSend`. An error without a code counts as failed, not as fresh |
| `OwnerBalances.tsx` (Money)                | `ReadNote` with the saved line; row buttons off; `canSend` to `SettleConfirm`              |
| `TechBalanceScreen.tsx` (a tech's balance) | The same, for Close week                                                                   |

`SettleConfirm` has `canSend` already. Its default of `true` goes, so a new screen can't forget it. The words are
`money.toSettle.savedOffline` and `money.toSettle.savedFailed`.

## Autopilot default (Edan can change)

- The saved line is above the total in Money, and above the amount on a tech's balance
- With two businesses, each block goes by its own read; offline turns off both
