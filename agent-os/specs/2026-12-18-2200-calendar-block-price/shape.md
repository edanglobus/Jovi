# Shape: Web calendar blocks show price and offered to N (B264)

## Scope

The web calendar's Day view blocks show the second line the approved design shows: the place,
then the quoted price ("Sunset Park · $120", "Park Slope · $300") or, for a job out on offer,
"offered to N" ("Bay Ridge · offered to 2"). B228 left this out ("Out of scope": the block
subtitles). Sources: approved design `design/web/calendar-week-and-assign/` (Assign tech /
Drawer `188:9350`, the Day grid behind the drawer), B228 spec
`../2026-12-18-1930-calendar-assign-header` (same field rules), B121 board rule (`offered_to`
from `dispatch.open_offer_tech_ids`).

The Week view keeps "Mike · 9:30": the design's Week / Default (`188:9141`) shows no price there.

## Where the data comes from

The calendar answer (`GET /v1/calendar`), which has neither field today. Additive, per job:

| Field              | Source in `jobs.calendar` (new migration, `create or replace`)                      |
| ------------------ | ----------------------------------------------------------------------------------- |
| `quotedPriceCents` | `jobs.jobs.quoted_price_cents` (null when not set)                                  |
| `offeredTo`        | `cardinality(dispatch.open_offer_tech_ids(...))` when status is `offered`, else `0` |

Same rules as `jobs.board_row` and `jobs.free_techs` (B228), so board, drawer and calendar agree.
Access stays `job.view_all` (the calendar's), the same people who see price on the board. Still no
phone, customer id, customer name or paid amounts (the B23 rule; the route test that checks
`customer|phone|amount` keeps passing unchanged).

## Contract (`packages/shared/src/contract/jobs.ts`)

- New `calendarJobPriceSchema` (exported, type `CalendarJobPrice`): `quotedPriceCents` (int,
  nullable, cents), `offeredTo` (int >= 0)
- Not wired yet: the red step (`test-writer`) spreads it into `calendarJobSchema`
  (`...calendarJobPriceSchema.shape`), updates `calendar.repo.ts` parse, fixes typed
  `CalendarJob` test fixtures (web, mobile, shared: data only) and runs `pnpm contract`

## Routes used

| Route                    | Change                                                                 |
| ------------------------ | ---------------------------------------------------------------------- |
| `GET /v1/calendar` (B23) | Each job gains `quotedPriceCents`, `offeredTo` (additive). Access same |

No new route. No table change.

## Web (`apps/web/src/features/calendar`)

- `calendar.ts`: `dayBlockLine(job)` as plain logic, next to `weekBlockLine`
- `DayGrid.tsx`: passes `detail={dayBlockLine(job)}` to `Block`
- Words through `t()` (reuse `calendar.assign.offeredTo`, add `calendar.dayBlockLine`); money
  with `formatMoney(..., { trimZeroCents: true })` from `@jovi/shared`

## Defaults decided here (small, reversible UX)

- The place stays the job's `address` as the calendar answers it (the design's short area name,
  "Sunset Park", needs an address split that does not exist)
- An `offered` job with open offers shows "offered to N" and not its price (the design's
  Unassigned block); with no open offer left (offeredTo 0) it shows the price rule
- No price and not offered: the address alone, as today

## Touches

- Folders: `apps/web/src/features/calendar`, `apps/web/src/i18n`, `apps/api/src/modules/jobs`
  (calendar repo parse), `packages/shared/src/contract` (jobs), `supabase/migrations` (new file
  replacing `jobs.calendar`), `supabase/tests`, `apps/api/openapi.yaml`; typed test fixtures only in
  `apps/mobile/src/features/calendar`, `packages/shared/src/calendar`
- Tables: none changed (reads `jobs.jobs`, `dispatch` open offers)
