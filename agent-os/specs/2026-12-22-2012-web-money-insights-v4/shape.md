# Shape: web Money and Insights to v4 (B347)

Sources, already approved: `../2026-12-22-0900-ux-review/` (change 7: Money starts with who owes you),
picture `design/v4/ux-review/phone-money.png` (Figma 331:3241); `../2026-12-22-0100-ui-shift-v4/`
("Tables", "Color", "Buttons"), pictures `design/v4/jobs-table.png` (327:2679) for tables and
`screens-ledger.png` (303:1937) for cards. No picture draws web Money or Insights in v4: they use only
approved v4 pieces. No new route, contract, table or permission. The API decides every number.

## Two PRs

Both pages in one PR is too big to review (about 25 components, and Insights needs new chart pieces).

| Part            | PR                        | Folders                                                                   |
| --------------- | ------------------------- | ------------------------------------------------------------------------- |
| **1. Money**    | PR 697 (this one)         | `features/money`, `en.ts`, `ui.css`                                       |
| **2. Insights** | the next one, its own row | `features/insights`, `en.ts`, `packages/ui/src/web` (new pieces, stories) |

Part 1 builds after PR 686 (B345) is merged into `pre-develop` and this branch: it changes `DataTable`
(focus back to the row, one-line text) and `en.ts`. Part 2 shares no code with part 1.

## Part 1: Money, top to bottom

1. **Header**: "Money" and today's subtitle. The questions line stays under it
2. **Who owes you**: `StatStrip` with Techs owe you ("From Dani and Mike") and You owe ("To Carlos")
3. **Settle up**: `DataTable`, one band "Settle up", a row per tech, $0 techs too, in today's order
4. **Look back**: `GroupCard`, This month to `/insights` and History to `/insights/history`
5. **Settlement history**: `DataTable`, one band, the 10 newest as today; a row opens it read only

| Settle up table | Wide                                                 | Card (under 900 px)               |
| --------------- | ---------------------------------------------------- | --------------------------------- |
| Tech            | avatar and name, "Naomi (disputed)" as today         | `start`                           |
| Status          | `Badge`: Owes you, You owe (warning, info), Settled  | `status`                          |
| Last settled    | "Dec 5, 2026" or "—"                                 | `note` "Last settled Dec 5, 2026" |
| Balance         | end aligned, "+$416.50", "−$63.00", "$0.00" as today | `end`                             |
| Button          | Settle up, when the balance is not 0                 | the same                          |

History table: Tech, Closed ("Dec 5, 2026" over "14 lines"), Amount ("$416.50 received"). Card: name,
amount, "Closed Dec 5, 2026 · 14 lines".

### Decisions (autopilot, small and reversible)

- **Settle up on the row replaces the header menu** (`SettleUpMenu` goes, and its rule in `ui.css`): the
  same list twice. A press opens what the menu opened: the tech's drawer on its confirm step. Nothing is
  sent before Mark as received or Mark as paid
- **Offline or "Couldn't refresh"**: the row's button stays but does nothing (`busy` on the table's
  action), as the menu's button did: a settle-up closes the live balance, not the held one
- **A row still opens the tech drawer** with the open lines
- **"Owed to you" becomes "Techs owe you"**, the words of the picture and of Today
- **"6 jobs since Friday" is not shown**: `listBalances` doesn't give it. B381 adds it; Last settled stands
  there until then. Nothing is counted in the app
- **"Settle-up day is Friday" is not shown**: no read of this page has it, and Today says it
- **Look back** shows only with `analytics.view_all`, and only when Insights shows the same business
  (first by id), as Today does for Money's links. It gives History the way in it lacked (issue 262)
- **Settlement history stays on the page**: the web has room, and nothing else on web lists settle-ups
- With no settle-up, or while they load, the history is a `GroupCard` with one calm line, so its title stays.
  When every read failed, the card holds the banner with Try again
- **A Confirm that answers late** (its drawer was closed while it sent) changes only its own tech's step,
  never another's. If it failed, a banner on the page says "Couldn't complete settlement" with that tech and
  Settle up. It goes for good once that tech's balance reads $0.00. There is one banner: a second tech's late
  failure replaces the first one's. After a business change nothing is said: the balance is still there when
  the owner comes back
- **The person wins over the URL**: once they open any drawer, a link's drawer still waiting for its read
  doesn't open
- **Drawers keep their look**: tech, old settlement, questions, Accept and pay. B374 redesigns every web drawer
- Loading, error, empty, offline and stale parts stay from `features/ui`, as on Today (B346)

### Must keep working

`/money?settle=<techId>&business=<id>` and `/money?questions=open&business=<id>` (Today's buttons, B346):
`url.ts` and the URL tests of B346 don't change (`use-url-drawer.ts` only learns that the person opened a drawer). Also unchanged: the reads and query keys, one
Idempotency-Key per confirm step, the clean start on a business change, the questions and Accept and pay flow.

## Part 2: Insights

Same pages, numbers, order, links and words; only the look and these pieces change.

| Today                                 | v4                                                                                                       |
| ------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| Five tiles                            | `StatStrip`; its `line` gets `lineTone?` good or bad                                                     |
| Highlights                            | `GroupCard` "Highlights", a `ListRow` each, with a See jobs link                                         |
| Month menu                            | `Menu` with a secondary button; the shown month is marked (`MenuItem` gets `checked?`)                   |
| Bar cards (job type, payment, source) | `ChartCard` and `BarList` (new)                                                                          |
| By technician                         | `ChartCard` and `BarList`, with an avatar                                                                |
| 6 months, weekday, hour               | `ChartCard` and `ColumnChart` (new)                                                                      |
| Technician payroll                    | `DataTable`; the API's total in its totals strip, not as a last row                                      |
| History: chips and table              | `Segmented` and `DataTable`; a row opens its month                                                       |
| Compare: chips and three cards        | month menus, a Button, a ButtonLink; `GroupCard` with a `ListRow` per number (`amountTone?` good or bad) |
| Export to Excel, Export payroll       | secondary `Button`                                                                                       |

New in `packages/ui/src/web`, each with a story: `ChartCard` (`title`, `line?`, `action?`, `children`; its
head is also the payroll table's `header`), `BarList` (`rows` `{id, label, line?, avatar?, value, size,
href?, name?}`), `ColumnChart` (`columns` `{id, label, title, size, top, href?, name?}`), both with `render`
for the router's link.

- **Bars are ink and warm gray**, not blue: in Ledger, blue is only the logo, links, Tertiary buttons and focus.
  The top (or asked) bar is ink. The API's order and numbers stay, and each bar's value is also in words
- **Green only for good news, red only for bad**, on the change line and Difference, as today
- The payroll total moves to the totals strip because a total must not look like a data row

### Decisions while building part 2 (autopilot, small and reversible)

- `Menu` gets optional `open`, `onOpenChange` ("Change date range" opens the month menu) and `align`; a
  menu longer than the window scrolls (Compare has 24 months)
- `GroupCard` gets an optional `line` under its title, for Compare's "This year" and "Last year"
- `BarList`: only the highest bar is ink, the first on a tie, others the soft tone of `ColumnChart`
- By technician's bar is the tech's revenue as a share of the highest tech's
- "See jobs" is named "See jobs: Cash, November 2026", so the name holds the seen words (WCAG 2.5.3). The
  bars keep "Open Cash jobs, November 2026"
- `ChartCard`'s head is its own export, `ChartCardHead`, used as the payroll table's `header`
- A linked bar's value is its link's description, as the link's name hides the words inside
- More than 7 columns on a narrow card show every second label, the top one's always
- A picked secondary `Button` (`aria-pressed`) is filled with `bg/selected` (Same month last year)
- `DataTableText` and `StatStrip` values have their whole text as `title`, since they can be cut
- Under 900 px the payroll total is one line: "Total: Jobs 1,300 · Revenue $79,280.00 · …"
- `StatCard` had no user left, so it is removed with its test

## Permissions

`balance.view_all` and `analytics.view_all` as today; the API decides. The page hides Settle up without
`settlement.manage`, and exports without `export.run` and `job.view_all` (display only).

## Touches

Part 1: `apps/web/src/features/money`, `apps/web/src/i18n/en.ts`, `apps/web/src/features/ui/ui.css`,
`apps/web/AGENTS.md`. No tables.
Part 2: `apps/web/src/features/insights`, `apps/web/src/i18n/en.ts`, `packages/ui/src/web`,
`packages/ui/visual`, `packages/ui/AGENTS.md`, `apps/web/AGENTS.md`. No tables.

Part 2 is built as B440 by autopilot run 091266ba.
