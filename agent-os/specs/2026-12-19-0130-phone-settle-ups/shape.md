# Shape: Settle-ups on the phone (B194)

## Scope

F12 "period settlements with their jobs" and "Excel export on every settlement", on the owner's
phone. Two screens: Settle-ups (every closed settlement, newest first, grouped by month, filter
by tech) and One settle-up (its totals, its jobs, Export). Export reuses `exportSettlement` (B71).
The existing settlement routes (`listSettlements`, `getSettlement`) answer one tech at a time and
no job fields, so two read routes are added for what the design shows.

Designs (approved 2026-12-18), `design/mobile/new-settle-ups-job-share-and-give-backs/`:

- `settle-ups-settle-ups-list-default.png` (S.1): Back "Balances", eyebrow "Money", title
  "Settle-ups", subtitle "Every week you closed with a tech.", chips "All techs" + one per tech,
  month header "December" + "3 settle-ups", rows: avatar initial, name, "Dec 7–13 · 9 jobs",
  amount, "Dani paid you" / "You paid Carlos", chevron
- `settle-ups-one-settle-up-default.png` (S.2): Back "Settle-ups", eyebrow "Closed Fri, Dec 12
  by Avi", title "Dani · Dec 7–13", subtitle "Dani paid you $416.50", totals card (Jobs closed,
  Collected, Parts paid back, Dani's share, line, Dani paid you), "9 jobs" + "Tap a job to see
  its money lines", job rows "#1043 · Water heater repair" / "Fri, Dec 12 · cash" / "$420.00",
  "6 more jobs", button "Export this settle-up"
- `settle-ups-settle-ups-list-empty.png` (S.3): "No settle-ups yet" / "When you close a week with
  a tech on Balances, it shows here with its jobs." No action
- Loading, error, offline: no settle-up states were drawn; use the app's existing shared state
  components as History does (`states-history-and-export` look). No new layout

## Routes

Contract in `packages/shared/src/contract/analytics.ts` (exported from `@jovi/shared`), not yet
in `analyticsRoutes`: `test-writer` adds them with the red tests and runs `pnpm contract`.

| Method | Path                            | Access             | Errors                                                            |
| ------ | ------------------------------- | ------------------ | ----------------------------------------------------------------- |
| GET    | `/v1/settle-ups`                | `balance.view_own` | 400 `validation_failed`, 403 `permission_denied`, 404 `not_found` |
| GET    | `/v1/settle-ups/{settlementId}` | `balance.view_own` | 400 `validation_failed`, 403 `permission_denied`, 404 `not_found` |
| GET    | `/v1/exports/settlements/{id}`  | (exists, B71)      | unchanged                                                         |

### `listSettleUps` (query `businessId`, `techId?`, `limit`, `cursor`)

- **Answer 200**: `{ items, nextCursor, timeZone, techs }`. `items`: settlements newest first
  (`closedAt`, then id), each the `getSettlement` settlement plus `techName`, `jobs` (distinct
  jobs of its settled moves) and `firstMoveAt` (oldest settled move). `techs`: every tech with
  a settlement the caller may see, name A to Z (the chips), not paged
- **Who**: with `balance.view_all` (live) every tech's; else only the caller's own. `techId` of
  another tech without `balance.view_all`: 404 (same words as `listSettlements`). Business B: 404
- Cursor paging as `listSettlements` (`pageQuerySchema`, default 25, at most 100). The DB door
  takes the cursor's time and id together or not at all (a half cursor raises)

### `getSettleUp` (params `settlementId`, query `businessId`)

- **Answer 200**: `{ timeZone, settleUp, closedByName, totals, jobs }`. `jobs`: one per distinct
  job of the settled moves, closed date newest first: `jobId`, `number`, `jobType`, `closedAt`,
  `paymentMethod`, `amountCents`. `totals` over those jobs: `jobsClosed` (count of those jobs, same as the list's `jobs`: only closing or correcting a done job writes a job move),
  `collectedCents` (sum of amounts), `partsPaidBackCents` (part costs the tech paid),
  `techShareCents` (sum of tech shares). The amount the screen calls "paid" is
  `settleUp.amountCents` (the settled moves), never a sum made on the phone
- Job values are the job's saved close values (after any correction), as the Excel Jobs sheet
- **Who**: same rule as `getSettlement` / `exportSettlement`: the settlement's tech, or a caller
  with `balance.view_all` (live); else 404. No customer name or address in the answer
- Read-only: writes no ledger, settlement, job or audit row (only Export audits, as B71)

### DB

New migration, read only, no table or index change (pilot scale; `settlements_business_tech`
serves the per-tech list; an index on `(business_id, closed_at desc, id desc)` for the
whole-business list is a later scale step, `scale-1000.md`): `analytics.settle_ups(business, tech, cursor at,
cursor id, limit)` and `analytics.settle_up(business, settlement)`, security definer, caller
checked live as `analytics.settlement_export` does, job fields through the jobs door
`analytics.settlement_export` already uses (granted to no one). Add both to
`supabase/tests/business_isolation.sql` (hot file: add lines only). Adapter
`adapters/db/settle-ups.repo.ts`, use cases `application/list-settle-ups.ts`,
`application/get-settle-up.ts`, routes `adapters/http/settle-ups.routes.ts` (new files; one
wiring line each in `analytics/index.ts` and `app.ts`).

## Phone

Feature folder `apps/mobile/src/features/settle-ups` (new; Money tab links to it like History):

- **Entry**: the owner's Money tab (Balances) gets a `SettleUpsLink` row, same component look as
  `HistoryLink`, shown only to a caller holding `balance.view_all`. The README says "Opened
  from Balances" and the list's Back says "Balances"; the link itself is not drawn (question
  for Edan in the PR)
- **Settle-ups screen** (`app/settle-ups/index.tsx`): `useSettleUps(techId)` (infinite query,
  loads the next page at the list end). Pure helpers in `settle-ups.ts`, unit tested:
  - month groups by `closedAt` in `timeZone`, header "<Month>" + "{n} settle-ups" (n = rows
    loaded in that month; a year other than the current one shows "December 2025")
  - period "Dec 7–13": `firstMoveAt` day to `closedAt` day in `timeZone`; one day shows
    "Dec 12"; across months "Nov 30–Dec 6"; across years "Dec 29, 2025–Jan 3"
  - direction: `amountCents` < 0 "<Name> paid you" with the absolute amount; > 0 "You paid
    <Name>"; 0 "All settled" (existing `money.settled`)
  - name null: "Former tech" (existing `money.owner.formerTech`), initial "?"
  - chips: "All techs" then `techs`; picking one asks with `techId`
- **One settle-up screen** (`app/settle-ups/[settlementId].tsx`): eyebrow "Closed <Ddd, Mmm
  d> by <name>" ("Closed Sat, Dec 12" when `closedByName` is null; the design's "Fri" was drawn for 2025, Dec 12, 2026 is a Saturday), title "<Name> · <period>",
  subtitle "<direction> <amount>", totals card rows as the design, "{n} jobs" header, first 2
  job rows then "{n} more jobs" that shows the rest, a job row opens `app/job/[jobId]` (the
  existing read-only past job with its money lines)
- **Export**: "Export this settle-up" calls `exportSettlement`, writes the file to cache and opens
  the share sheet. Move the history feature's `ShareDevice` and file writer down to a shared
  place (`apps/mobile/src/platform` or `@jovi/ui`-free helper) and use it from both, no copy.
  While running the button shows the busy state; 403 shows the existing export error words
- Money with `formatMoney` from `@jovi/shared`, dates with the existing date helpers, text via
  `t()` keys `settleUps.*` in `apps/mobile/src/i18n/en.ts`

## Out of scope

- "in cash" after "Dani paid you $416.50": a settlement does not record how the money changed
  hands. Needs a product decision (store a method on close?) - question for Edan
- The tech's own "My settle-ups" (`design/mobile/earnings`, B195 and later)
- Settle-up weekday and the calendar-week label (B195); the period here is first move day to
  close day
- Web settle-ups; changing `listSettlements` / `getSettlement`

## Decisions (autopilot run 24884515, build)

- Period label: first settled move's day to the close day in the business time zone ("Dec 7–12"
  for a close on Dec 12). The acceptance line that read "Dani · Dec 7–13" now reads "Dec 7–12"
- Weekdays follow the real calendar: Dec 12, 2026 is a Saturday, so "Closed Sat, Dec 12" and
  "Sat, Dec 12 · cash" (the design's "Fri" was drawn for 2025)
- "in cash" after "Dani paid you $416.50" stays out of scope (needs-edan)
- Settle-ups link on the Money tab, owner only (`balance.view_all`), as specced
- "7 more jobs" after the first 2 job rows, as specced
- Jobs door: a new `jobs.settle_up_rows` (number, payment method, status, tech-paid parts, tech
  share; no customer field) instead of widening `jobs.settled_rows`, which the export still uses
- A member without `balance.view_own` live (or removed) gets not_found from both doors (the API
  answers 404), never 42501
