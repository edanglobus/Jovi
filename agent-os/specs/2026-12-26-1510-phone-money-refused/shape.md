# Shape: Money hides what a refusal took back (B731)

Phone Money, a tech's balance, settle-ups and History keep the last names and amounts when the API refuses the next read.
Jobs to settle (`2026-12-25-2330-jobs-to-settle`) already drops them. The same rule now holds here. No route, table or
permission changes.

## The rule, as in Jobs to settle

- **Refused** is `not_found`, `permission_denied` or `no_business` (`isGoneCode`). It is the query's answer, never its error:
  under an error TanStack Query keeps the old names, and they would come back when the next read gets no answer
- Helpers in `@jovi/shared`: `orRefused` around the read, `isRefused` where it is shown. New next to them: `pagesOrRefused`,
  for the four reads that come page by page
- No network, a 500 or an error without a code keep the old data as today (B711: `savedView`, nothing can be sent)
- In a list read page by page, one refused page hides every page

## Reads

| Read                                                          | After a refusal                                                                                                 |
| ------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| `money/use-owner-balances` (Money, a tech's balance)          | Total, rows, Jobs to settle row and the settle note go; an open check closes. On a tech's page the lines go too |
| `money/use-ledger-lines` (a tech's page, a person's own card) | Every line goes; the balance over them goes by its own read                                                     |
| `money/use-my-balance` (own card)                             | The amount and the lines go                                                                                     |
| `settle-ups/use-settle-ups`                                   | Rows and the tech chips (they hold names) go                                                                    |
| `settle-ups/use-settle-up`                                    | The whole settle-up and Export go                                                                               |
| `settle-ups/use-my-settle-ups` (balance and list)             | Either one refused hides both                                                                                   |
| `history/use-month-history`, the job list                     | The whole month goes: tiles, customers, techs, amounts                                                          |
| `history` month numbers and months list                       | Hidden while the refusal is the last answer, now for all three codes (today only `not_found`)                   |

- **Shared keys**: `monthInsights` and `historyMonths` are also read by owner-job, past-job, search and insights, so their
  answer keeps its shape here: a `Refused` in that cache would break those screens. A refusal there stays an error, which the
  next failed read replaces. So Month detail turns this business's held job lists into the refusal (`refuseLists`), stops one on
  its way, and asks for none until the numbers are back
- **Held copies**: every month, filter, tech chip and tech's lines has its own copy. A refused month (its numbers or its job
  list, under any filter), settle-ups list or lines list takes all copies of that list in the business. A refused list is old at once (`listStaleTime`), so it is asked again as soon as it opens
- **The check**: `useSettle` is told that the balances are refused. It shows no check and no note, and the settle desk drops
  both (`desk.drop()`), so they don't open again by themselves
- Jobs to settle and the settle-up day handle a refusal already

## Defaults (autopilot, Edan can change)

- Words: `money.refused` "You can't see balances here any more." and `settleUps.refused` "You can't see settle-ups here any
  more.", with Try again. History keeps `history.gone`, with no button
- A refusal of the balances also drops the settle desk's note and open check, so nothing comes back with the balances. The
  answer of a settle-up already on its way then writes no note. The desk stops a second send only while that call is out; after
  an "unsure" answer the server is the guard
- A refused next page counts as a refusal of the whole list
- `money.lines.refused` "You can't see these lines any more." when only the lines are refused
- Each read drops only its own list, in all its copies. Another list (one settle-up, My settle-ups) goes when it is read again

## Touches

`apps/mobile/src/features/money`, `apps/mobile/src/features/settle-ups`, `apps/mobile/src/features/history`, `apps/mobile/src/features/shell` (`refused-lists.ts`), three lines in
`apps/mobile/src/i18n/en.ts`, `apps/mobile/AGENTS.md`. No tables.
