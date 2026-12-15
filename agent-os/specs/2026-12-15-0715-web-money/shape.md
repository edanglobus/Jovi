# Shape: Money on web, balances, lines, close week, old settlements (B102, W4)

## Scope

The owner web's `/money` page (sidebar "Money", today `ComingSoonPage`): who owes whom right now,
each tech's open ledger lines, Close week per tech, and the settlement history where an old
settlement opens read-only. Web only. **No API, contract or DB change**: five existing ledger
routes. Owner correction has no approved web design, so it is Out of scope (needs-edan).

Sources: `reference/product-spec.md` F5 ("Per tech: 'Dani owes the business $430' or 'Business
owes Dani $210', with jobs. 'Close week' records the payment and resets"), F12 ("period
settlements with their jobs", "A closed settlement is locked"), 8.6 ("Balances and settlements:
owner yes, tech own only, view"), 10 ("end of week (Balances, mark paid, close period)");
`reference/v0-acceptance.md` F5 (balance = sum since the last settlement; Close week settles,
resets and locks; the tech sees exactly the same balance and lines), F9/F12 ("An old settlement
opens read-only"), Security (balances per business, ADR 0010).

## Design (which frame wins)

- `design/web/reports-and-payroll` **Balances and settlements** (Figma `71:3127`, approved
  2026-12-13): title "Money", subtitle "Who owes whom right now, and every settle-up you've
  done.", **Settle up** button, four cards (Owed to you, You owe, Collected this week, Next
  settle-up), chips (This week, Last week, November), Export to Excel, a table (Tech, Jobs,
  Collected, Their share, Status, Balance, Last settled), then **Settlement history** ("Every
  closing, newest first. Open one to see the jobs in it.", See all)
- Words of the confirm step: the phone's approved **Confirm settlement** dialog
  (`design/mobile/owner-companion-balances`, B89), same words
- Components and states: B99 web layout (`PageHeader`, `StatCard`, `Table`, `StatusPill`,
  `Drawer`, `EmptyState`, `LoadingState`, `ErrorState`, `OfflineBanner`)
- `design/web/new-money-and-payroll-web` (Refund, Unpaid invoices, Pay run, Dispute, Payout
  history) is a monthly payroll product that V0 does not have: not built (Out of scope)

## Routes used (existing only, `packages/shared/src/contract/ledger.ts`)

| Method | Path                             | Access              | Used for                                       |
| ------ | -------------------------------- | ------------------- | ---------------------------------------------- |
| GET    | `/v1/balances`                   | `balance.view_own`  | `listBalances`: every tech with entries        |
| GET    | `/v1/ledger-entries`             | `balance.view_own`  | `listLedgerEntries`: a tech's open lines       |
| POST   | `/v1/settlements`                | `settlement.manage` | `closeSettlement`: Close week, Idempotency-Key |
| GET    | `/v1/settlements`                | `balance.view_own`  | `listSettlements`: a tech's settlements        |
| GET    | `/v1/settlements/{settlementId}` | `balance.view_own`  | `getSettlement`: one settlement and its lines  |

The API decides every number and every permission; the page only picks, sorts and words them.
Dates through the business time zone (`useBusinessDay`), never the browser's.

## The page

1. **Header** (`PageHeader`): "Money", the design subtitle, **Settle up** (shown with
   `settlement.manage` and at least one tech with a balance not 0). It opens a small menu of
   those techs (name and amount); picking one opens that tech's drawer at the confirm step
2. **Two cards** (`StatCard`): **Owed to you** = sum of what techs owe (balances below 0, shown
   positive), detail "From Dani and Mike" (names, largest first; "From 3 techs" when more than
   two; none when 0). **You owe** = sum of balances above 0, detail "To Carlos" (same rule)
3. **Table** (`Table`): one row per tech from `listBalances`, $0 techs too (design shows Sara
   "Settled"). Columns: **Tech** (name, "Former tech" when null), **Status** (`StatusPill`:
   "Owes you" below 0, "You owe" above 0, "Settled" at 0), **Balance** from the business's side
   as designed ("+$416.50" when the tech owes, "−$63.00" when the business owes, "$0.00"),
   **Last settled** (the tech's newest settlement date, "—" when none). Order: largest amount
   first, then name; $0 rows last (the phone's B89 order). Click or Enter opens the tech drawer
4. **Tech drawer** (`Drawer`, title the tech's name): the phone's line over the amount ("Dani
   owes you", "You owe Carlos", "All settled with Sara"), the amount, then the tech's open ledger
   lines (`listLedgerEntries`, 20 a page, Show more), worded and signed as the phone's B91/B142
   lines (the same lines the tech sees, v0-acceptance F5). Footer **Close week** with
   `settlement.manage` and a balance not 0
5. **Confirm step** (inside the drawer): the phone's words ("Mark $416.50 as received?",
   "Confirm that Dani paid you. This closes Dani's week and starts a new balance at $0.", "Mark
   as received", Cancel; mirror "as paid" when the business owes). Confirm sends
   `closeSettlement` with one Idempotency-Key per confirm step, so Try again never makes two
   settlements. Success: balances, that tech's lines and the history read again, the drawer
   shows the new $0 state. 409 `nothing_to_settle`: "Already settled", read again. Other
   failure: "Couldn't complete settlement" with Try again (same key). Offline: Confirm is off
6. **Settlement history**: `listSettlements` asked per tech from the balances list (pilot: 2 to
   5 techs), 10 each, merged newest first, the 10 newest shown. Row: icon, title the tech's
   name, detail "Closed Dec 5, 2026 · 14 lines", amount "$416.50 received" (the tech paid the
   business, `amountCents` below 0) or "$63.00 paid" (above 0), chevron. Empty: "No settle-ups
   yet". A tech's history failing shows "Couldn't load settle-ups" with Try again; the table
   stays. Click opens the settlement drawer
7. **Settlement drawer, read-only** (`getSettlement`): title "Dani · Dec 5, 2026", the amount
   line, its lines worded as above (no job type: the answer has none). No button that changes
   anything: no Close week, no correction (v0-acceptance "An old settlement opens read-only")
8. **States**: loading (`LoadingState`), error ("Money couldn't load", Try again), empty (no
   tech with entries: "No balances to settle"), offline (`OfflineBanner` above held data, Settle
   up and Confirm off), stale (a reload failed with data held: "Couldn't refresh" banner). 403
   or 404: held data goes, the error state shows. No business with `balance.view_all`: "No
   access to money", nothing asked

## Decisions (autopilot, small and reversible)

- **Business**: `firstBusinessWith(businesses, ["balance.view_all"])` (the nav shows Money by
  that action). Close week and Settle up also need `settlement.manage` in that business
- **Shared, not copied**: the word-free parts of the phone's `owner-balances.ts` and `settle.ts`
  move down to `packages/shared/src/balances.ts` (exported from the door): `balanceTotals`
  (owed-to-you cents, you-owe cents, the techs on each side, largest first), `compareBalances`
  (largest amount, then name, $0 last), `settleSide` ("received" below 0, "paid" above 0, null
  at 0). The phone's `balancesTotal`, `balanceRows` and `settleDialog` use them and their tests
  still pass. Words stay per app (`t()`)
- **History by fan-out**: one `listSettlements` per tech, no new business-wide route (ledger
  routes stay as they are; the pilot has 2 to 5 techs). "See all" waits for that route
- **One settlement per row**: V0 settles per tech, so a row is one tech's closing, not a "Week
  of Nov 28 – Dec 4" across techs
- **Settle up** opens a tech menu, then the drawer's confirm step: no approved web dialog places
  it; the confirm words are the approved phone ones
- **Signs**: the table Balance and the history amounts read from the business's side (design);
  the lines in the drawers read as the tech sees them (phone, F5 "same lines")
- **Dates** with `formatDate(..., { show: "date" })` in the business zone ("Dec 5, 2026"; the
  design's "Dec 5" drops the year)
- **Logic in plain `.ts`** (`money.ts`: cards, rows, history merge, drawer words, page state,
  business; `settle.ts`: confirm flow) tested in node; components with `renderToString`; hooks
  in `hooks/`; no polling: TanStack Query asks again on window focus and on Try again

## Out of scope (candidate backlog rows, needs-edan)

- **Owner correction on web**: no approved web screen to change a closed job's amount
  (`correctJobAmount` exists, B17). needs-edan, "Design missing (Edan)". Row: "Owner corrects a
  closed job's amount on web from the job or the tech's lines (F4, F5; from B102)"
- **Jobs, Collected, Their share** columns, **This week / Last week / November** chips and the
  **Collected this week** card: need per-period sums per tech (new route). Row: "Money on web:
  jobs, collected and share per tech per period, period chips (F5, F9; from B102)"
- **Next settle-up** card ("Fri, Dec 12 · Weekly"): needs a settle-up schedule setting, a
  product decision. needs-edan
- **Export to Excel** of balances or a settlement (F12 "every ... settlement"): the B27 export
  holds jobs only. Row: "Excel export of a settlement and of balances, with a ledger moves sheet
  (F12; from B102)"
- **See all** and a business-wide history with paging. Row: "List every tech's settlements in
  one paged route for the web history (F12; from B102)"
- **Week grouping** ("Week of Nov 28 – Dec 4", several techs, "cash + Zelle", job count): with
  the row above; payment methods per settlement need the jobs behind it
- **Job type names** on a settlement's lines (the answer has plain entries); open the job from a
  line (no closed-job web screen yet)
- **Payroll** designs (`new-money-and-payroll-web`: refund, unpaid invoices, pay run, dispute,
  payout history): not V0; same question as issue #220
- Closing a tech whose lines net to $0 (B89 needs-edan, unchanged)
