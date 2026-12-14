# Shape: Web dashboard (B100, W1)

## Scope

The owner web's first page, `/` (Dashboard), on today's board: what needs the owner (jobs no tech
took yet), what is moving (taken jobs), what comes later today and what closed today, the day's
revenue and how much cash techs hold (product spec F7: "Daily revenue and how much cash techs
hold. Same screen on the owner web"). Web only: `apps/web/src/features/dashboard/`, the `/`
route and i18n. No API, contract or DB change.

## Design

Two approved sections draw this page (both `approved 2026-12-13`). Per `design/README.md` ("the
`0N-…` web section wins over the earlier web drafts"), **`design/web/01-dashboard-owner-and-dispatcher`
wins**: page header "Business overview" + date, a row of stat cards, "Needs attention" list,
"Team jobs today" table, and its Empty, Loading, Error and Offline frames. The earlier draft
`design/web/dashboard` only lends the card names that 01 has no API for: "Jobs today" with
"N done · N moving · N waiting" and "Waiting for accept" with "Oldest N min". Nav is B99's
(section 15), unchanged.

## Routes used (existing only)

| Method | Path           | Access             | Used for                                                      |
| ------ | -------------- | ------------------ | ------------------------------------------------------------- |
| GET    | `/v1/board`    | `job.view_all`     | stat cards, Needs attention, Team jobs today (B20)            |
| GET    | `/v1/balances` | `balance.view_own` | Cash techs hold, only when the token gives `balance.view_all` |

## The page

1. **Header**: `PageHeader` "Business overview", subtitle the board's `day` written in the
   business `timeZone` ("Tue, Dec 15, 2026"), never the browser's day
2. **Stat cards** (01 card style):
   - **Revenue today**: `revenueCents` (formatMoney)
   - **Jobs today**: count of open now + later today + closed; line "N done · N moving · N waiting"
     (done = closed with status done; moving = Open now and taken; waiting = Open now and not
     taken; later today jobs count only in the total)
   - **Unassigned**: jobs in Open now not taken yet (new, offered); line "Oldest N min" from
     the oldest `since`, or none when 0
   - **Cash techs hold**: sum of `-balanceCents` over balances below zero (positive balance =
     the business owes the tech), line "From N techs". Shown only when the token gives
     `balance.view_all` in the business (else `/v1/balances` answers only the caller's own)
3. **Needs attention** (01 card): one row per not taken Open now job: job type name, "Offered to
   N techs · 4 min" (or "No tech yet · 4 min" when `offeredTo` is 0), urgent mark. Oldest first.
   Empty: "Nothing needs you right now"
4. **Team jobs today** (01 table, `Table`): every job taken today and every job later today and
   closed today: columns Job (type name + time: scheduled time or minutes since), Technician
   (`techName` or "No tech yet"), Status (pill), Amount (done jobs only). Order: in progress,
   later today, closed
5. **States** (`pageState` from `features/ui`): loading (`LoadingState`), error (`ErrorState`
   "Dashboard couldn't load" + Try again), offline (`OfflineBanner`, held board keeps showing),
   empty when the board has no job today and no tech holds cash: `EmptyState` "No activity
   today" / "New jobs, payments and closed jobs will appear here." (01 Empty, its "Change date
   range" button dropped: the board has no range)

## Decisions (autopilot, small and reversible)

- **Business**: the first business, sorted by id, where the token gives `job.view_all` (same as
  the phone's first board). A business picker waits on business names (B80, B41)
- **Live**: asks every 4 s while the tab is visible (TanStack Query `refetchInterval`, not in the
  background), same as the phone (B20 "under 5 s"); balances ask with the board
- **Lost access** (403 or 404): held data no longer shows; the error state shows
- **Rows are read-only**: the job drawer is B101. No "New job" button until the New job drawer
  (B101) exists, no "Open dispatch board" link until the calendar (B104)
- **Minutes** worked out on the web from `since` ("4 min", "1 h 5 min"), the same words as the
  phone. Plain `.ts`, tested in node. Not moved to `@jovi/shared` in this item (would touch
  `apps/mobile`); a later chore may
- **Status pill words** from the glossary: New, Offered, Accepted, On the way, Arrived, Done,
  Canceled

## Out of scope (no API yet, or another module's open PR)

- Revenue MTD, Jobs done, Avg ticket with "vs prior period", the Revenue chart, date range and
  technician filters: monthly analytics (F9, B26/B106; `analytics` module has an open PR)
- Missed calls card and calls in Needs attention: calls (V1 telephony, no route)
- On duty / Team today (who is free): needs a member list route with names and live tech state
  (`identity`/`dispatch` modules, B79)
- Cash per tech by name: needs a member list route with names (B89); this page shows one total
- Job number and customer name on rows: `/v1/board` leaves them out on purpose (B20); adding
  them changes `jobs.ts` (open PR) - backlog row
- Search bar (⌘K), "Ask Jovi", New job button, job drawer, business picker
