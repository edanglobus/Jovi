# Shape: phone Money starts with who owes you (B381)

Change 7 of `../2026-12-22-0900-ux-review/` (approved by Edan 2026-12-22). Picture:
`design/v4/ux-review/phone-money.png` (Figma 331:3241). The web did its half in B347
(`../2026-12-22-2012-web-money-insights-v4/`). The API decides every number.

## The page, top to bottom

One scroll. An owner (`balance.view_all`):

1. "Money", then "Settle-up day is Friday"
2. **Total card**: "Techs owe you", "$416.50", then "You owe Carlos $63.00" or "You owe 2 techs $120.00"
3. **Settle up**: one row per tech, largest first, $0 last
4. **Look back**: This month, History, Settle-ups

| Tech    | Title                   | Line                                                | Button               |
| ------- | ----------------------- | --------------------------------------------------- | -------------------- |
| Owes    | "Dani owes $310.00"     | "6 jobs since Fri, Dec 18"; never settled: "6 jobs" | Settle up, secondary |
| Is owed | "You owe Carlos $63.00" | the same                                            | Settle up            |
| $0      | "All settled with Sara" | the same; no open job: "Last settled Fri, Dec 18"   | none                 |

- Settle up opens today's confirm dialog on this page. Nothing is sent before Mark as received or Mark as paid
- A tap on the rest of the row opens that tech's balance and lines, as today

**A tech** (`balance.view_own` only) keeps today's order and words: Look back (This month, History, My
settle-ups) first, then their own balance card with its lines and "Question a line". The lines can be
long, so links under them would be hard to find. Only the three buttons become the v4 Look back card.

Someone who owns one business and works in another: the owner parts, Look back, then their own cards.

## API contract

`listBalances` (`GET /v1/balances`, `balance.view_own`, input and errors unchanged). Each row adds:

| Field       | Type                    | Meaning                                                           |
| ----------- | ----------------------- | ----------------------------------------------------------------- |
| `jobs`      | whole number, 0 or more | Different jobs behind the ledger entries that are not settled yet |
| `settledAt` | UTC time or null        | The tech's last settle-up; null when none yet                     |

The same two facts, names and meaning as Today's balance row (`getJobBoard`, B375), so the two never
disagree. A job settled before and corrected since counts once: it has an open line again.

- Contract: `listedBalanceSchema` in `packages/shared/src/contract/ledger.ts` (added with this spec).
  The red step puts it in `listBalances` and runs `pnpm contract`. `balanceSchema` stays for code that needs
  only the amount
- Definer function: `ledger.balances(uuid)`, `create or replace` with the same signature, checks, order and
  grants, in one new migration `<version>_balance_jobs.sql` (sorts after `20261223232000`). No new table,
  column or index. `ledger.open_balances` and `ledger.tech_balances` don't change
- `supabase/tests/business_isolation.sql`: its line with `ledger.balances(uuid)` stays as it is
- **Who sees what doesn't change**: with `balance.view_all` every tech with entries, else one row, the
  caller's own. A tech can already read both facts in their own lines and settle-ups
- Order: migration, then API, then the apps. Older apps drop the two fields; the older API reads the new
  function's answer. A new app needs the new API

"Settle-up day is Friday" reads `getBusinessDetails` (`settleUp.weekday`), as the Me tab does. No change there.

## Where it lives

- `features/money`: `MoneyScreen` (uses `TabScreen tab="money" scroll`), and `app/(tabs)/money.tsx` renders
  only it. `OwnerBalances` moves to v4 `Card`, `GroupCard`, `ListRow`, `Button`, `FormNote`. `LookBack` draws
  the rows. The confirm dialog becomes `SettleConfirm`, used here and on the tech's balance screen
- Each feature says if and how its row shows, as a plain function behind its door that gives
  `{id, title, line, icon, href}` or null: `insights`, `history`, `settle-ups` (two). `InsightsLink`,
  `HistoryLink`, `SettleUpsLink` and `MySettleUpsLink` go
- `features/business-settings`: its door gives the settle-up day read, with the key it has, so a new day set
  in Me shows here
- Shared with the web already: `balanceTotals`, `compareBalances`, `settleSide`, `businessClock`, `formatDay`,
  `weekdayName`. The rest is words, which stay in each app. Nothing new moves down
- `packages/ui`: one new icon name, `clock`, for both doors (History in the picture). No new library

## Decisions (autopilot, small and reversible)

- **Three rows in Look back**, not the picture's two. Its History says "Past jobs and settle-ups", but the
  phone's History has no settle-ups, and today's Settle-ups button is the only way to that list. So History
  says "Past jobs, month by month" and Settle-ups has its own row
- **"since Fri, Dec 18"**, not "since Friday": the words of the web's Today, and never the wrong Friday
- **$0 techs show, last, with no button**, as on the web. Today the phone hides them
- **Name as the business sees it**, whole, never cut to a first name
- **Settle-up day** shows only for the one owner business with `business.manage` (what the read needs).
  With two owner businesses, or while the read loads or fails, there is no line
- **Two owner businesses**: one block each, with "Business 1" over its card, as today. Look back comes once
- **Settle up works on a list kept after a failed reload**, as Close week does today: the amount seen is sent
  (`seenBalanceCents`) and the API refuses another one
- **One dialog, one answer**: the phone has no time limit on a call, so Cancel works while it sends.
  An answer that comes after that never changes another tech's dialog. If it failed, or the
  balance had changed, a line over the rows names the tech (the web does the same). Settle up again with a tech whose
  answer is still out shows that same dialog, so one settle-up is never sent twice
- **One settle desk per person and business**, in memory above the screens (`money/settle-desks.ts`): Money and the
  tech's balance screen share the open dialog, the answers on their way and the line. It goes when the person does
- **A failed or lost answer reads the balances again**: the server may have settled. The dialog and its key stay
- **No day before the zone is read**: UTC's day can be the wrong one, so the row says "6 jobs" until then
- **Large text**: big amounts shrink to one line, ledger lines wrap, `Dialog`'s words scroll over its buttons, and a
  `LegacyButton` label of two lines is centered. The last two are shared, so every dialog and old button gets them
- Both Settle-ups rows read "What was settled, and for which jobs", with the wallet icon
- `ListRow` with an avatar and an end moves the end under the words a little sooner (words 208 wide, not 160): at 320
  the words had one word per line
- Success plays the success haptic. "Balances", "By technician", the long note about cash and the row arrow go
- The tech's balance screen, Settle-ups, History and This month keep their v3 look (B354, B461, B462)

## Touches

`apps/mobile/src/features/{money,settle-ups,history,insights,business-settings}`,
`apps/mobile/src/features/shell/phone-shell.test.ts`, `apps/mobile/src/app/(tabs)/money.tsx`,
`apps/mobile/src/i18n/en.ts`, `packages/ui/src` (icon `clock`, `ListRow`, `Dialog`, `LegacyButton`), `packages/shared/src/contract/ledger.ts`,
`packages/shared/src/index.ts`, `apps/api/src/modules/ledger/adapters/db/ledger.repo.ts`,
`apps/api/openapi.yaml`, `supabase/migrations`, `supabase/tests`, web test fixtures of `listBalances`.
Tables: none changed; reads `ledger.entries`, `ledger.settlement_entries`, `ledger.settlements`.
