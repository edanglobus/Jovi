# Acceptance: Tech's ledger lines under their balance (B91)

Sources: `reference/v0-acceptance.md` F5 ("A tech's balance always equals the sum of their ledger
moves since the last settlement"; "A tech sees exactly the same balance and lines as the owner,
and only their own"), F4 ("An owner change creates a new correction move"), and
`reference/product-spec.md` F5 ("Dani owes the business $430 ... with jobs. The tech sees the
same screen"). The API side (only unsettled entries, newest first, own lines only, 404 for
another tech) is already tested by B17 and B18 (`2026-12-14-0600-ledger-balance`,
`2026-12-14-0700-settlement`). The app has no component test runner, so each line tests the
feature logic the screen calls (`features/money/lines.test.ts`, `ledger-lines.test.ts`).

## Lines (F5)

- [ ] Given a tech with lines since the last settle-up, when the Money tab shows, then their lines show under their balance in that business, newest first, in the order the API answers
- [ ] Given a `job` entry, when it shows, then it reads "Job", its date, and its amount from the tech's side: "+$X" when the business owes the tech more, "−$X" when the tech owes the business more
- [ ] Given a `correction` entry, when it shows, then it reads "Amount corrected", its date and its signed amount the same way
- [ ] Given a zero or whole-dollar entry, when it shows, then the amount still has cents ("$0.00", "+$40.00") and no rounding
- [ ] Given more lines than one page, when the tech taps "Show more", then the next page is asked with the last answer's cursor and added under the lines shown; with no next cursor there is no "Show more"
- [ ] Given the lines ask, when it is sent, then it asks `listLedgerEntries` for the caller's own `techId` in that business, with the page size

## States

- [ ] Given no lines since the last settle-up, when the Money tab shows, then the card shows "All settled" and no list
- [ ] Given the lines are loading, failed, or the phone is offline, when the Money tab shows, then the lines show a loading, retry or offline state, and the balance above still shows
- [ ] Given lines already shown, when "Show more" fails, then the shown lines stay and a retry shows

## Permissions

- [ ] Given someone who sees every balance (the owner), when the Money tab shows, then no lines of their own are asked (their by-tech lines are B89)
- [ ] Given a person in two businesses, when the Money tab shows, then each business's card asks and shows only that business's lines (ADR 0010)

## Out of scope

- Job name, customer or address on a line: an entry holds only `jobId`. Needs a product
  decision on what a line names, then a contract change (asked in a `needs-edan` issue)
- Tapping a line to open its job (job screens are in `features/tech-job`, PR #116)
- The owner's by-tech balances and lines, and Close week from the phone (B89)
- Past settle-ups and their lines on the phone (`listSettlements`, `getSettlement`)
- The business time zone on the device (dates use the device zone, as the offer screens do)
