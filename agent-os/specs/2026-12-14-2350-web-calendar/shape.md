# Shape: Web calendar (B104, W2)

## Scope

The owner web's `/calendar` page (sidebar "Calendar", today `ComingSoonPage`): one business day
with a column per tech plus **Unassigned**, job blocks placed by business time and colored by
status, a red "now" line, day arrows and Today. Read only, on the B23 calendar route. Product
spec F11 (owner day view per tech plus Unassigned, blocks colored by status, now line) and
v0-acceptance "F7, F11" (a scheduled job in the tech's column at the right time and length; a
job not taken under Unassigned). No API, contract or DB change.

## Design

`design/web/dispatch-board/dispatch-board-day-by-technician.png` (Figma `70:2508`, approved
2026-12-13) is the page: title "Calendar", day toolbar (arrows, "Thursday, Dec 11", Today),
legend (Scheduled, On the way, In progress, Closed, Offered), hour rail, Unassigned column first
then one column per tech (initial + name), red now line with the time. It is the only web frame
titled Calendar and matches the B99 nav (Calendar section, from `design/components/15-web.png`;
the `02-dispatch-board` "Dispatch board" timeline belongs to the other nav list B99 set aside,
needs-edan from B99). The 02 frames lend only the state layouts: Loading, Error, Empty, Offline
(`design/web/02-dispatch-board-owner-and-dispatcher/`), the same way B100 used 01.

## Routes used (existing only)

| Method | Path           | Access         | Used for                                   |
| ------ | -------------- | -------------- | ------------------------------------------ |
| GET    | `/v1/calendar` | `job.view_all` | the day: `timeZone`, `techs`, `jobs` (B23) |

`days` is always 1 here. `assignJob` (`allowOverlap`, 409 `tech_busy`) exists, but the approved
web Calendar frame has no assign action, so the page does not call it (see Out of scope).

## The page

1. **Header**: `PageHeader` "Calendar". The frame's grey line ("Drag-free in V0: click an
   empty slot...") describes slot and job clicks this item does not ship, so no subtitle
2. **Toolbar**: back and ahead arrows (one day), the day title "Thursday, Dec 11" (long
   weekday, the asked business day, never the browser's), Today button, legend of the five looks
3. **Grid**: hour rail ("8 AM"); columns Unassigned (warning ink, as the design) then each tech
   in the API's order (by name), with an initial badge. A tech with no jobs still has a column.
   Hours shown: 8 AM to 8 PM, widened to the hour of any job that starts earlier or ends later
   that day. Many techs: the grid scrolls sideways, names cut with "…"
4. **Blocks**: top and height from business-time start and `minutes`; first line job type
   name, second line the address; look by status (new, offered = Offered, dashed, in
   Unassigned; accepted = Scheduled; on_the_way = On the way; arrived = In progress; done =
   Closed). Two jobs of one column that overlap in time sit side by side (lanes), so neither
   hides. Urgent jobs carry the urgent mark used on the dashboard. Colors from token CSS
   variables, same look map as the phone's `looks.ts`
5. **Now line**: when the shown day is today in the business time zone, a red line across the
   columns at now, with the time ("2:40") on the rail; none on other days. Moves each minute
6. **States** (`pageState`): loading (`LoadingState`), error (`ErrorState` "Calendar couldn't
   load" + Try again), offline (`OfflineBanner` above the held day), stale ("Couldn't refresh"
   banner above the held day, like the dashboard), empty (02 Empty: `EmptyState` "No jobs
   scheduled for Thursday" / "Change the day or create a job. New jobs appear in the
   unassigned queue."; its Create job button dropped until B101). No business with
   `job.view_all`: "No access to the calendar", nothing asked

## Decisions (autopilot, small and reversible)

- **Shared logic moves down**: the phone's pure calendar time code in
  `apps/mobile/src/features/calendar/calendar.ts` (`businessClock`, `placeBlock`, `nowLine`,
  `shiftDay`, `weekStart`, `calendarRequest`, `weekDays`, `lanes`, `statusLook`, types
  `CalendarView`, `StatusLook`) moves as is to `packages/shared/src/calendar/` and is exported
  from `@jovi/shared`. The phone file re-exports it, so its code and tests do not change. Text
  helpers (`t()`) stay per app. No open PR touches either folder
- **Web hooks move down**: `useVisible` and `useNow` move from `features/dashboard/hooks` to
  `features/ui` (one door); the dashboard imports them from there. The dashboard's business
  pick (`dashboardBusiness`) becomes `ownerBusiness` in `features/ui` for both pages
- **Business**: the first business, by id, where the token gives `job.view_all` (as B100)
- **First day**: the browser's date on load (the time zone is unknown before the first read);
  Today then means the business day of now in the read `timeZone`
- **Live**: asks again every 15 s while the tab is visible (`CALENDAR_REFRESH_MS`, as the
  phone), stops when hidden, off the page, or access is gone (403, 404: held day goes too)
- **Blocks and empty slots open nothing** yet: job drawer and New job drawer are B101
- **Second line** is the address: the route has no area (B62), customer or amount
- **Day only**: the frame's Day / Week switch is not shown; there is no web Week frame

## Out of scope

- **Overlap warning on web** (v0-acceptance "Assigning over an existing job shows an overlap
  warning"): the web Calendar frame has no assign action and there is no web overlap dialog
  frame (the phone's `calendar-new-calendar-slot-overlap-warning.png` is phone only). The API
  rule already ships (B23, 409 `tech_busy`, `allowOverlap`). needs-edan: which web screen
  assigns (job drawer B101, or the 02 Assigning panel) and its overlap dialog frame. Proposed
  row: "W2b Assign from the web with the overlap warning (`tech_busy`, Assign anyway)"
- Week view on web (no web Week frame; needs-edan: reuse the phone Week frame?)
- Click an empty slot to create a job there, click a job to open it, New job button (B101)
- Drag to move or assign (V1), filters, map, unassigned queue list (02 Dispatch board)
- Amount and area on blocks (route change in `jobs.ts`, open PR #143; B62)
- Realtime instead of polling (B122 pattern)
