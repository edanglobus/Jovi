# Shape: settle up checks the amount seen (B441)

Close week settles whatever is open at that moment. If a job closes (or an amount is corrected)
after the owner read "$416.50" and before they confirm, the settlement takes the new line too, and
the owner paid or received another amount than the one recorded. Now the apps send the amount the
person saw, and the API refuses when the live balance differs. Found in reviews of #684 and #697.

The backlog row says F7; the rule belongs to F5 (Balance and settlement).

## Contract

`POST /v1/settlements` (`closeSettlement`), access `settlement.manage`, idempotent. Path, answer
and the other errors stay.

| Part  | Change                                                                                      |
| ----- | ------------------------------------------------------------------------------------------- |
| Body  | New optional `seenBalanceCents` (integer cents, signed as `balanceCents` in `listBalances`) |
| Error | New 409 `balance_changed`: the live balance is not `seenBalanceCents`, nothing was settled  |

The error holds no amount: the app reads balances again. Same shape as `total_changed` on
estimates (`decideEstimateByHand`). The contract and `openapi.yaml` are already on the branch.

## Database

New migration `20261223110000_settle_seen_amount.sql`: `ledger.close_settlement(business uuid,
tech uuid, seen_cents bigint default null)` replaces the two-argument one. No table changes.

Order inside: permission, `lock_tech_week`, one read of the open entries (ids and sum),
`nothing_to_settle` when there are none, then `balance_changed` when `seen_cents` is not null and
differs from that sum, then the writes. It stays `volatile`, `security definer` with
`search_path = ''`.

- **The check uses the same read that is settled**, after the lock, in the same transaction. The
  API never compares on its own: a read before the call would bring the gap back
- **A job close doesn't take the lock.** One that commits before the read makes the sum differ and
  is refused; one that commits after is not in the ids, so it stays open for the next week. Either
  way nothing unseen is settled. A correction takes the lock and lands before or after as well
- **Drop and create, not a second overload**: with an overload a two-argument call is ambiguous.
  The default keeps the running API's two-argument call working while a deploy migrates first
  (`standards/database/migrations.md`). A new function is open to everyone by default,
  so revoke from `public, anon, authenticated, service_role`, then grant to `jovi_api`; update the
  signature in `business_isolation.sql` and `settlement.sql`. The PR notes the `drop function`

## API

`requestHash` covers the body, so the amount is part of the request:

- Same key and amount again: the first answer, no check (the balance is 0 by then)
- Same key, other amount: 409 `idempotency_key_reused`
- A refusal rolls back and keeps no key, like `nothing_to_settle`
- No amount: the body hashes as it does today, so a key sent before the deploy still repeats

## Apps

Both apps, in `features/money` (`settle.ts`, `use-settle.ts` and the confirm step):

- **The amount is fixed when the step opens.** Its words show that amount and Confirm sends it,
  also on Try again. Today the words follow the live query, so a background reload could change
  them under the finger, and a changed amount under the same key would be refused as reused
- **Words, amount and key live together in the step** (in its flow). Web puts back the step that was
  sent when it fails, also when the same tech's step was opened again with a new amount since: it
  then shows the amount of its own key
- **Refused** works like "Already settled": the step closes, balances and lines are read again (web:
  the history too), and the note under the amount reads "The balance changed, so this
  didn't go through. Check the amount and try again." The next Close week opens a new step with the new
  amount and a new key. Never sent again by itself
- **Web, step closed while it was sending**: the page's "Couldn't complete settlement" banner shows,
  as for any failure, because the owner thinks it was settled

## Decisions (autopilot's, small and easy to change)

- **Optional field**: phone builds already installed don't send it and can't be updated at once, and
  making a field required breaks `/v1`. They keep today's behavior, unchecked. Web and new phone
  builds always send it. Requiring it needs a minimum app version or `/v2`: a later row
- **Compare the amount, not the lines**: moves that cancel out (+$10 and -$10) pass, since the money
  that changes hands is what the person saw. The settlement lists its lines.
  Accepted limit: equal amounts can hide a new week whose sum is identical (settled by someone
  else, then new jobs add up to the same cents), so that week is settled
- **Nothing open answers `nothing_to_settle`** even with an amount: "Already settled" says more
- **Whole balance only**: there are no partial settlements in V0, so a smaller amount is a refusal,
  not a part payment
- **The refusal words** are new; the places they show are the ones built for "Already settled"

## Shipping

The API ships before the web build. A web build that is ahead sends the field to an old API that
ignores it and settles unchecked, as today, for that short window.

## Security

- Who may settle doesn't change: `settlement.manage`, checked in the API and live in the database,
  before anything is compared. No one else can use the refusal to guess a balance
- `seenBalanceCents` is only compared. The recorded amount is always the sum of the ledger entries
