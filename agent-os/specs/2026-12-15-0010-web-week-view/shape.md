# Shape: Web calendar Week view (B146, W2)

## Scope

The owner web's `/calendar` page gets a **Week** view next to the B104 Day view: Monday to
Sunday, a column per day, job blocks by business time and status, the red "now" line in
today's column, an "All techs" filter for one tech's week, a Day / Week switch, and a click on
a day's header that opens that day in the Day view. The load error keeps the toolbar (both
views). Product spec F11 ("Owner: day view with a column per tech plus Unassigned; week view;
blocks colored by status; now line") and v0-acceptance "F7, F11" (right time and length;
days by the business time zone). Read only. **No API, contract or DB change.**

## Design

`design/web/calendar-week-and-assign/` (approved 2026-12-14, Figma section `188:9138`):

- `calendar-week-default.png` (`188:9141`): toolbar (arrows, "Dec 8 – 14", Today, "All techs"
  filter, legend, Day / Week switch), hour rail, MON 8 … SUN 14 day heads with today circled,
  blocks with job type and "Mike · 9:30" (tech or "Unassigned", start time), side by side when
  they overlap, red now line with "2:40" on the rail
- `calendar-week-empty.png` (`188:9977`): grid stays, a card "No jobs this week" / "Jobs you
  create or schedule for Dec 22 – 28 show up here." with New job and "Go to this week"
- `calendar-day-error.png` (`188:10186`): toolbar stays, the grid's place shows "Couldn't load
  the calendar" / "Check your connection and try again. Your jobs are safe." / Try again

The other frames of the folder (assign drawer, tech busy, move, assign error) are B147.

## Routes used (existing only)

| Method | Path           | Access         | Used for                                                           |
| ------ | -------------- | -------------- | ------------------------------------------------------------------ |
| GET    | `/v1/calendar` | `job.view_all` | the week: `from` = Monday, `days` = 7 (`MAX_CALENDAR_DAYS` 7, B23) |

The route already answers up to 7 days with `timeZone`, `techs` and the jobs starting in them,
and `@jovi/shared` already has `weekStart`, `calendarRequest("week", day)`, `weekDays`, `lanes`
(B23, B104). So the week needs no new route and no change in `apps/api/src/modules/*`.

## The page

1. **One `day` state, one `view` state** (`day` | `week`). Day shows `day`; Week shows the week
   that holds `day` (Monday to Sunday). Day opens first (as B104). Asks
   `calendarRequest(view, day)`
2. **Toolbar**: arrows move one day or one week (`shiftDay`); title "Thursday, Dec 11" (Day) or
   "Dec 8 – 14" ("Dec 29 – Jan 4" across months); Today = business today (its week in Week);
   "All techs" filter (Week only, as the design); legend; Day / Week switch. Toolbar shows in
   every state but loading and no access, using the asked day when nothing is held
3. **Week grid**: hour rail; seven day heads "MON" + "8", today (business time zone) circled;
   each day's jobs by the business day they start on (`weekDays`), placed by `placeBlock`,
   side by side by `lanes` per day. Hours 8 AM to 8 PM, widened to the hour of any job of the
   week outside them. The now line runs in today's column with the time on the rail
4. **Week block**: first line job type name (urgent mark as Day), second line
   "Mike · 9:30" or "Unassigned · 3:00" (tech name from `techs`, start in business time, no AM /
   PM, as the design). Look by status (same `looks`)
5. **Filter**: "All techs" (default) shows every job, Unassigned included; one tech shows only
   that tech's jobs. Client side, from `techs`; stays when the week changes
6. **Click a day head**: Day view of that day
7. **States**: loading, offline and stale banners as B104 (both views). Error (both views):
   toolbar stays, `ErrorState` "Couldn't load the calendar" / "Check your connection and try
   again. Your jobs are safe." / Try again (design 188:10186; replaces B104's "Calendar couldn't
   load" without toolbar). Week empty (no shown job after the filter): grid stays, card "No jobs
   this week" / "Jobs you create or schedule for {range} show up here." / "Go to this week"
   (Today's week). Day empty stays as B104
8. **UI built for change**: pure logic in `calendar.ts` (`week.ts` if it grows), the page stays
   thin (`CalendarPanel` gets `view`, `day`, `techId`), components `WeekGrid` (reuses `Block` with a `detail` line),
   `ViewSwitch`, `TechFilter` in `components/`, words in `src/i18n/en.ts`, colors and sizes from
   token CSS variables and `looks.ts`

## Decisions (autopilot, small and reversible)

- **Day opens first**: the frame named "Week / Default" is the Week's default state, not the
  page's first view; B104's behavior stays
- **View and day stay in page state, not the URL** (decided in the build run): small and
  reversible, no change to `routes/calendar.tsx`; a deep link can move them to search params later
- **Switching views keeps `day`**: Week shows `day`'s week; back to Day shows `day` (or the
  clicked day)
- **Filter is Week only** (the Day frames have none; Day already splits by tech). A native
  `<select>` styled as the design's button (keyboard and screen reader for free)
- **Header subtitle** ("Click a day to open it, click a job to open it…"): not shown, it
  promises the job drawer (B101), as B104 dropped the Day one
- **Week empty with a filter**: the card shows when the filtered week has no job
- **Load error has its own `LoadError`** in `components/`: the shared `ErrorState` has a fixed
  body; giving it a `body` prop is a later `ui` change
- **A job ending after midnight** is drawn in its start day, cut at the grid's end (as Day)

## Out of scope

- New job button (header and empty card) and click a job to open it: B101
- Assign or move from the calendar, tech busy dialog, assign error: B147; who is free: B145
- View and day in the URL (deep link), remembered between visits: needs a product call
- Day view filter, drag (V1), Realtime instead of polling (B122 pattern)
