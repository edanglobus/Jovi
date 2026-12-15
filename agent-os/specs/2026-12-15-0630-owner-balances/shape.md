# Shape: owner balances screen (B89)

## Scope

The owner's Balances on the phone Money tab (F5, from B19): one total, a line per tech by name,
tap a tech to see the jobs behind the number, and Close week ("Mark as received") from the
phone. Today the Money tab shows nothing for someone who sees every balance (B19 left it to
this item). Mobile, plus one small API change: the balances answer names each tech.

Sources: `reference/product-spec.md` F5 ("Per tech: 'Dani owes the business $430' or 'Business
owes Dani $210', with jobs. 'Close week' records the payment and resets. The tech sees the same
screen"), 8.6 (Balances and settlements: owner yes, tech own only), 10 ("end of week
(Balances, mark paid, close period)"); `reference/v0-acceptance.md` F5 ("balance always equals
the sum of their ledger moves since the last settlement", "'Close week' creates a settlement,
resets the balance and locks its jobs", "A tech sees exactly the same balance and lines as the
owner, and only their own"), Security (balances per business, ADR 0010).

Design (approved 2026-12-13, not stale): `design/mobile/owner-companion-balances/`
(Balances / Default, Confirm settlement / Dialog), `design/mobile/states-balances/` (Empty,
Loading, Error, Offline). Figma section `40:351`, screens `16:226`, `20:311`.

## Route

Changed: `GET /v1/balances` (`listBalances`, `packages/shared/src/contract/ledger.ts`). Same
method, path, access (`balance.view_own`), query and errors (404 `not_found`). Only each row
grows a name, so no new member list route and nothing in `apps/api/src/modules/identity`:

```ts
export const balanceSchema = z.object({
  techId: z.uuid(),
  techName: z
    .string()
    .nullable()
    .describe("The tech's name as the business sees it; null when the person was deleted"),
  balanceCents: z.int().describe("Positive: the business owes the tech. Never stored"),
});
```

- Read through `ledger.balances(business)`: a new migration `create or replace`s it to add
  `tech_name` from `identity.member_name(business, tech)` (the name the board, calendar and
  free techs use). Function only, no table change, grants unchanged
- Ledger repo (`apps/api/src/modules/ledger/adapters/db/ledger.repo.ts`) maps `tech_name`
- Reused as is: `GET /v1/ledger-entries` (any tech's lines with `balance.view_all`),
  `POST /v1/settlements` (`closeSettlement`, `settlement.manage`, Idempotency-Key; 201, 409
  `nothing_to_settle`, 404 `not_found`)

## Rules (from the design and F5)

- **Who sees it**: in each business where the person has `balance.view_all`, the Money tab shows
  that business's Balances (B19's own-balance card stays for `balance.view_own` only). More than
  one such business: one Balances block each, "Business 1", "Business 2" as B19 does (names
  wait on B80)
- **Total card** "Owed to you": the sum of what techs owe the business (rows below 0, shown
  positive). Under it "You owe Carlos $63.00" when one tech is owed, "You owe 2 techs $120.00"
  when more, hidden when none. The info note as designed
- **By technician**: one row per tech with a balance not 0: initial, name, amount, "Owes you"
  (below 0) or "You owe them" (above 0; the design's "him", we hold no gender), chevron.
  Largest amount first, then name. No name (deleted person): "Former tech"
- **Tap a tech** opens their balance and lines (F5 "the tech sees the same screen"): the B19 card
  words and B91 `LedgerLines` asked for that tech, back bar "Balances". With `settlement.manage`
  and a balance not 0, a button opens the Confirm settlement dialog
- **Confirm settlement** (designed dialog). Tech owes: "Mark $416.50 as received?", "Confirm that
  Dani paid you. This closes Dani's week and starts a new balance at $0.", "Mark as received",
  "Cancel". Business owes, the mirror: "Mark $63.00 as paid?", "Confirm that you paid Carlos.
  This closes Carlos's week and starts a new balance at $0.", "Mark as paid". Confirm sends
  `closeSettlement` with one Idempotency-Key per dialog, so Try again never makes two
  settlements. Success: the dialog closes, balances and lines read again
- **States**: loading, offline and error as B19 (`balanceState`); a failed reload keeps the last
  list. Empty (no row with a balance): "No balances to settle". Close week failure: "Couldn't
  complete settlement" with Try again (same key); 409 `nothing_to_settle` reads "Already
  settled" and reloads
- **Built for change**: words through `t()`, money through `formatMoney`, tokens and components
  from `@jovi/ui`, logic in `features/money` pure functions and hooks, screens thin

## Decisions (autopilot, small and reversible)

- Names ride on `listBalances` instead of a new member list route: the owner needs exactly the
  techs with balances in one call, and `apps/api/src/modules/identity` is busy (PRs #213, #223)
- The Close week button sits on the tech's balance screen: the list row's tap is "see every job
  behind the number" by design, and the button opens the designed dialog
- Techs at $0 are not listed: the screen answers "who owes whom"

## Out of scope (needs Edan or later items)

- "This week · Dec 7-13" date line: balances run from each tech's last settlement, not a
  calendar week, so which dates to show is a product call. Needs Edan. Title and subtitle stay
- Where Close week sits (tech screen button vs on the list): no approved screen places the
  button. Built on the tech screen; needs Edan to confirm
- First-visit tooltip ("1 of 3"): needs a tooltip tour across screens, later item
- "Change dates" on the empty state, "unconfirmed cash receipts" and "Review details" on the
  generated long-content and dialog states: no periods or cash confirmation in V0
- Closing a tech whose lines net to $0 (no button: nothing to receive or pay). Needs Edan if wanted
- Tapping a ledger line to open the closed job (B142 out of scope, no closed-job screen)
- Settlement history on the phone (History & Export), web Money (B102)
