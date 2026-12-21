# Shape: Tech My settle-ups (B317)

## Scope

The tech's own settle-ups on the phone (F12 "tech sees only own ... settlements"), with a Right
now card: their balance today (F5) and the day it settles (B195 `listHistoryMonths.settleUp`).
B194 built the owner's Settle-ups and One settle-up; B195 left this screen out. Read-only.

Design (approved 2026-12-13): `design/mobile/earnings/earnings-my-settle-ups-history.png`
(`73:4251`): eyebrow "Money · only your own", title "My settle-ups", subtitle "Every time you and
Bright Home squared up. Tap one to see the jobs in it.", card "Right now" / "Since the last
settle-up on Dec 5" / row "You owe Bright Home" "14 jobs · settle on Fri, Dec 12" "$416.50" ›,
card "Past" / "Newest first" / rows "Dec 5 · cash to Avi" "12 jobs · Nov 28 – Dec 4" "$388.00" ›.
States `design/mobile/states-earnings`: loading "Loading settlements…", error "Settlements couldn't
load" + "Try again", offline "You're offline" + "Check connection", empty "No settlements in this
period" (its "Change dates" button is out of scope), long content (wrapping).

## Routes

None added or changed. The screen reads, all as they are today:

| Route               | For                                                        |
| ------------------- | ---------------------------------------------------------- |
| `listBalances`      | the tech's own balance (Right now), via `myBalance`        |
| `listSettleUps`     | Past rows, paged; the newest one's `closedAt` for "Since"  |
| `listHistoryMonths` | `settleUp.nextOn` for "Settle on Fri, Dec 25"              |
| `listMyBusinesses`  | the business name ("Bright Home"); missing: "the business" |
| `getSettleUp`       | One settle-up (existing screen), tech-side words           |

## Decisions (autopilot, small and reversible)

- **Entry**: a "My settle-ups" link on the Money tab for someone who sees only their own balance
  (`seesOwnOnly` in `features/money`), next to the owner's Settle-ups link. Route
  `app/settle-ups/mine.tsx`, Back "Money"
- **Business**: the first business (sorted id) where the person sees only their own, as
  `balanceBusinesses`
- **Words from the tech's side**: settlement `amountCents` > 0 "{business} paid you", < 0 "You
  paid {business}", 0 "All settled". Balance > 0 "{business} owes you", < 0 "You owe {business}"
- **Past row**: the design's "Dec 5 · cash to Avi" slot shows the close day and the direction
  ("Dec 12 · Bright Home paid you"), since no method is stored. Period as B194 (`settleUpPeriod`,
  first move day to close day)
- **Settle on**: `formatDay(settleUp.nextOn)` as History does; asked on each focus
- **One settle-up**: the existing screen takes the business where the caller is a tech when they
  lack `balance.view_all`, and uses tech-side words ("You paid Bright Home", "Your share")
- **States**: one state for the screen: loading while any read is pending, offline or failed
  if the balance or settle-ups read fails, else ready. A failed `listMyBusinesses` or
  `listHistoryMonths` only drops the name or the "Settle on" line
- Pure helpers in `features/settle-ups/my-settle-ups.ts`, a `useMySettleUps` hook, a thin
  `MySettleUpsScreen`; text via `t()` keys `mySettleUps.*`; shared `StateCard`

## Touches

`apps/mobile/src/features/settle-ups`, `apps/mobile/src/app/settle-ups`,
`apps/mobile/src/app/(tabs)/money.tsx`, `apps/mobile/src/i18n`. No API, contract or table.

## Out of scope

See `acceptance.md`.
