# Shape: The week closed notice (B646)

`week_closed` has a switch, words, a push title and a channel, but no code records it. B72 left it out
("also needs a settlement door") and was marked done.

## What the source says

- **Who**: the tech. Product spec F17, list for "Tech": "... week closed"
- **When**: the week closes when the owner presses "Close week" for that tech, not on a day of the week. F5:
  "Closing a period writes a `settlement`"; v0-acceptance F5: "'Close week' creates a settlement". Automatic week
  close is a later idea in the product spec, and the settle-up day only reminds. So: no timer
- **How**: v0-acceptance F17: a category that is off stops at once; every notice sent also shows in the center

## Scope

When `ledger.close_settlement` writes a settlement, its tech gets one `week_closed` in that business: a center row, and
a push unless quiet hours hold it. The row has no job. It is written in the settlement's transaction, so there is
never one without the other. A refused close or a repeat of the same key writes none.

## Database: `20261227040000_week_closed_notice.sql`, functions only

20261227030000 is taken by open PR #966. Look for a newer one again before the push.

- `messaging.notify_week_closed(business uuid, tech uuid) returns integer`: new, invoker, `search_path = ''`, revoked
  from everyone. Same shape as `messaging.notify_fix_answered`: nothing for a person who is no longer an active
  member; then `messaging.record(..., 'week_closed', null)` (the switch, and no row for a tech with no login), then
  `messaging.queue_pushes` with `messaging.sent_answer` (quiet hours)
- `ledger.close_settlement(uuid, uuid, bigint)`: `create or replace` of the whole 20261223110000 body, same signature,
  so the grants stay. After the settlement's entries are written it calls the function above when `tech` is not
  `auth.uid()`. The answer does not change

No table, contract or category change.

## API

`closeSettlement` in `ledger/application/settlements.ts` gets `outbox` and calls `deliverDue(REQUEST_DELIVER_MAX)` after
`closed` only, like `askFix`, so the push goes now. The timer stays the fallback. `ledger/index.ts` passes the outbox it has.

## Apps

No change: phone and web already show "Week closed" with the business name, and the switch is in the tech's settings.

## Autopilot defaults (small, Edan can change)

- **No amount** in the row or the push: the words that exist have none
- **No notice to yourself**: an owner who closes their own week gets none, as with `job_closed` (B218)
- **A tap opens nothing** new: the row has no job, so it is only marked read

## Out of scope

- The amount in the row, or a tap that opens the settlement
- Automatic week close with a summary per tech (a later version in the product spec)
- Notices for weeks closed before this ships
