# Shape: Fix requests on web, owner sees open asks (B196)

## Scope

B69 lets a tech ask the owner to fix a done job's amount (reason chip and note, phone "Question
a line"). This item shows the owner those open asks on the web `/money` page (B102), in the
approved dispute drawer. Web only. **No API, contract or DB change**: one existing route,
`listFixRequests` (B69). Answering (Reply, "Accept and pay") needs product decisions: Out of
scope, needs-edan.

Sources: `reference/product-spec.md` 8.6 ("Edit amount after close": owner yes, tech "no (asks
for a fix)"; "Balances and settlements": owner yes); `reference/v0-acceptance.md` F4 ("A tech
cannot change the amount after close. An owner change creates a new correction move"), Security
(per business, ADR 0010).

## Design (which frame wins)

- `design/web/new-money-and-payroll-web/payroll-dispute-drawer.png` (Figma `156:11005`,
  approved 2026-12-13): drawer title "Question from Naomi", line "J-1842 · Drain cleaning · Dec
  9", card "Her note" with the quoted note and a small line under it, card "If you accept",
  footer Reply and "Accept and pay". Behind it the pay run shows "1 question from a technician"
  under the title and the row "Naomi (disputed)"
- V0 has no pay run page (B102 Out of scope): the drawer opens from the `/money` page, the pay
  run's two cues go to their twins there (the line under the header, the tech row's name)
- Components: B99/B102 `Drawer`, `Table`, `PagingFooter`, `Button`, text styles; no new screen

## Route used (existing, `packages/shared/src/contract/ledger.ts`)

| Method | Path               | Access             | Used for                                            |
| ------ | ------------------ | ------------------ | --------------------------------------------------- |
| GET    | `/v1/fix-requests` | `balance.view_own` | `listFixRequests`, `state=open`, every tech's asks  |

With `balance.view_all` the API answers every tech's asks, newest first (B69). The page only
counts, groups and words them.

## The page

1. **Questions line** under the `PageHeader`, only when open asks loaded and at least one: the
   design's words "1 question from a technician" / "3 questions from technicians", a link-style
   `Button`. "+" after the number when the API has a next page. Pressing it opens the questions
   drawer
2. **Tech row** (`BalancesTable`): a tech with an open ask reads "Naomi (disputed)" (design).
   The row still opens the tech drawer (B102: lines, Close week stay reachable)
3. **Questions drawer** (`Drawer`): every open ask, newest first, `FIX_REQUESTS_PAGE_SIZE` (20)
   a page, Show more (`PagingFooter`). Title "Question from Naomi" for one ask; "Questions from
   Naomi" when every ask is from one tech; else "Questions from technicians", and then each ask
   starts with the tech's name. Per ask: the line "#1842 · Drain cleaning · Dec 9, 2026" (job
   number like the phone's B69 line, ask date in the business zone, `formatDate` date only), a
   card "Their note" with the note in quotes ("No note" when null) and the small line "Reason:
   Parts missing" (reason words as the phone chips). No footer button in this item
4. **States**: the asks are asked with the balances, TanStack Query asks again on window focus
   and when the drawer opens; no polling. Loading or failed: no questions line, no "(disputed)",
   the rest of the page works as today. The drawer's next page failing: shown asks stay, Show
   more again. Offline: held asks stay. Business changes: A's asks are not kept while B's load

## Decisions (autopilot, small and reversible)

- **Entry**: the questions line, not the row, opens the drawer, so a disputed tech's lines and
  Close week stay one click away (B102). The row only shows "(disputed)"
- **"Their note"** for the design's "Her note": the API has no pronoun
- **Reason line** sits in the design's small "Receipt:" line slot (no receipts yet, B170)
- **Job number** "#1842" as the phone and the contract (`jobNumber` "Shown as #1042"), not the
  design's "J-1842"
- **Date** is when the tech asked (`createdAt`): the answer has no job date
- **Logic in plain `.ts`** (`questions.ts`: count words, disputed tech ids, drawer title and
  blocks) tested in node; components with `renderToString`; hook `hooks/use-questions.ts`;
  `readFixRequests` in `api.ts`; words in `src/i18n/en.ts` under `money.questions.*`

## Out of scope (needs-edan or later rows)

- **"Accept and pay"** and the **"If you accept"** card (needs-edan): an ask carries no amount
  (the phone sends a reason and a note), so "Parts paid back +$38.42" and "New pay for this job"
  have nothing to come from, and `correctJobAmount` needs a new amount. Owner correction on web
  has no approved design either (B102 needs-edan). Question: should the tech's ask carry the
  amount they expect (phone change), or does the owner type the new amount in this drawer (needs
  a design)?
- **Reply** (needs-edan): no reply data, route or tech screen to read it. Question: what does
  Reply do (a message to the tech, close the ask with no change?) and where does the tech read it?
- **Hold disputed lines** ("Disputed lines are paid after you answer them", "On hold"): issue
  #267 item 1, still undecided. Built default unchanged: no hold
- Receipt line (B170 storage); pay run page and its cards (monthly payroll, not V0);
  notifications (B197); answered asks history (`state=all`)
