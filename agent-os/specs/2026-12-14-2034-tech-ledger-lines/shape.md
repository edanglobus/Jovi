# Shape: Tech's ledger lines under their balance (B91)

## Scope

F5 on the tech's phone. Under each balance card on the Money tab (B19) the tech sees the lines
behind the number: every `job` and `correction` entry since the last settle-up, newest first, a
page at a time. The lines add up to the balance, because the API answers only unsettled
entries (`ledger.entries_page`, settlement migration) and the balance is their sum. The owner
sees the same lines for a tech on the by-tech screen (B89), which reuses this list.

Design: no screen of its own in `design/`. The lines reuse the approved row and list pattern of
`design/mobile/earnings/earnings-my-settle-ups-history.png` ("Past · Newest first": title,
muted detail line, amount on the right) inside the balance card of
`owner-companion-balances/balances-balances-default.png` ("Tap a name to see every job behind
the number"). States follow `states-earnings/` and `states-balances/` (loading, empty, error,
offline, long content).

## Routes

No new or changed API route. Used: `listLedgerEntries` (B17, `GET /v1/ledger-entries`, query
`businessId`, `techId`, `limit`, `cursor`) and `listBalances` (B17).

## Decisions (autopilot, small and reversible)

- **Where**: inside the existing balance card, under the number, so the tech sees the number
  and its lines together. No new route file, no new tab
- **One line**: title "Job" or "Amount corrected" (kind), detail the date (`formatDate`, date
  only, the device zone as on the offer screens until the business zone is on the device),
  amount on the right with its sign from the tech's side: "+$12.50" the business owes you more,
  "−$12.50" you owe the business more. Words and sign come from `lines.ts`, a pure function the
  test calls; the API's cents are shown as they are, never added up in the app
- **Pages**: 20 lines a page (`LEDGER_LINES_PAGE` in feature constants). "Show more" loads the
  next page with the answer's `nextCursor`; no button when it is `null`
- **States**: loading shows "Loading…", a failed load shows a retry, offline shows the offline
  words, and the balance above keeps showing. A failed "Show more" keeps the lines already
  shown. No lines shows only "All settled" (the empty state); a 0 balance with lines (+$10 and
  −$10) still shows its lines
- **Fresh**: lines are read again with the balance each time the Money tab shows (same focus
  rule as `use-my-balance`), so a close or a settle-up shows at once
- **Built for change**: `LedgerLines` takes `businessId` and `techId` so B89 can show any
  tech's lines; text through `t()`, values from `@jovi/ui` tokens

## Touches

`apps/mobile/src/features/money`, `apps/mobile/src/i18n/en.ts` (new `money.lines.*` keys only).
No API change, no tables.
