# Shape: what a refusal still leaves on the phone (B743)

Follows `2026-12-26-1510-phone-money-refused` (B731), same rule: a refusal (`isGoneCode`) is the read's answer, and what it
took stays gone when the next read gets no answer. Three places still broke it. No new words, looks, route or table.

## What is left today, and the change

| Left today                                                                                                   | Change                                                                                                                                                                    |
| ------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Month numbers: a refusal is an error, so the next read with no network ends it and the old totals are kept   | `use-month-history` answers with `orRefused`, under its own key `["historyMonth", businessId, month]`. A refusal takes every held month of the business and its job lists |
| Months list and settle-up day (`historyMonths`): the same                                                    | All three readers change together: `use-history-months`, `use-my-settle-ups`, `use-own-month`. Each reads `orRefused`, shows `unlessRefused`                              |
| A list left before its refusal lands: the `refuseLists` effect is gone with the screen, so other copies stay | The read itself calls `refuseLists`, not an effect: History's jobs, settle-ups, a tech's lines                                                                            |
| One opened settle-up stays held when the settle-ups list, or My settle-ups, is refused                       | That refusal also takes every held `["settleUp", businessId]`                                                                                                             |

## How

- **Own key for the month**: owner-job, past-job and search read `monthInsights` for the time zone only and show no total from it, so
  their copy may stay as it is. #1019 moves them to the small time zone read, so nothing is shared after it. Either PR can merge first
- **`shell/refused-lists.ts`**: a sibling of `refuseLists` for reads that are one answer, not pages (`{ refused: code }`), sharing
  its code. `wasRefused` and `listStaleTime` know both shapes, so a refused month, months list or settle-up is asked again as soon as it opens
- **In the read**: `refuseLists` also cancels the read that calls it and writes its answer. Tried on TanStack Query 5.108: the read ends as
  the refusal, on screen or left. The three effects go away, with `refusedCode` where nothing else uses it
- The month's job list stays off while the numbers are refused (no `ctx`), as today. `historyState` and `archiveState` get the refusal's code
- An answer for a person who signed out is `session_ended` (B697), not a refusal, so it takes nothing from the next person

## Defaults (autopilot, Edan can change)

- One refused settle-up takes only itself: it may be only that one that is gone
- A tech's own opened settle-up also goes when someone else's list is refused; it is asked again when opened
- A refused month does not take the months list, nor the other way: each goes when it is read again (B731's rule)
- A refused `historyMonths` hides the settle-up day in My settle-ups and My month, as when it was never read. Their other reads decide the rest

## Existing tests that change

- `history/refused-history-screen.test.ts`: `readNumbers` asks again under `historyMonth`, not `monthInsights`. No expectation changes
- Must stay green as they are: `history/settle-up-card.test.ts` and `insights/screens.test.ts` (they look for the `historyMonths` key in
  the source), `insights/own-pay-reads.test.ts`, `business-settings/settle-up-day.test.ts`, `settle-ups/refused-settle-ups-screen.test.ts`,
  `money/refused-balances-screen.test.ts`

## Left (files of open PRs)

- Nothing: `apps/mobile/AGENTS.md` is right since both PRs merged
- Owner job, Past job and the Jobs tab keep the old `monthInsights` answer in memory, never on screen, until #1019 merges

## Touches

`apps/mobile/src/features/history`, `apps/mobile/src/features/insights` (`use-own-month.ts`), `apps/mobile/src/features/settle-ups`,
`apps/mobile/src/features/money` (`use-ledger-lines.ts`), `apps/mobile/src/features/shell` (`refused-lists.ts`, `index.ts`). No tables.
Phone bundle, measured with the flags of `phone-bundle.yml`: iPhone 1.7 KB more, Android 4.4 KB more (0.1%).

Standards: `security/permissions.md`, `global/reuse.md`, `mobile/features.md`, `testing/tdd.md`.
