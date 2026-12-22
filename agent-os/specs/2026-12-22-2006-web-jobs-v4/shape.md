# Shape: web Jobs to v4 with the grouped table (B345)

Sources, already approved: `../2026-12-22-0100-ui-shift-v4/shape.md` ("Tables", "Jobs table"),
pictures `design/v4/jobs-table.png` (Figma 327:2679) and `jobs-table-small-screen.png` (327:3868).
Data: `searchJobsTable` (B371, `../2026-12-22-1800-jobs-table-api/`). Table: `DataTable` groups
(B372, `../2026-12-22-2000-data-table-groups/`). No new route, contract, table or permission.

## The page, top to bottom

1. **Header**: "Jobs", "What needs you first, then day by day." New job stays in the shell's toolbar
2. **Toolbar**: views (`Segmented`), search (`Input`, "Search jobs, customers, phone" as in the picture; 250 ms and rules as today), "Filters" (opens today's
   Filter jobs drawer). It wraps when narrow
3. **Filter row**: "Showing 8 of 128 jobs" (`totals.jobs` of `allJobs`), one chip per active filter,
   "Clear all"
4. **Table**: totals strip, group bands, rows, footer note and "Show older jobs". Under 900 px: cards

| View        | Asks                                               |
| ----------- | -------------------------------------------------- |
| All jobs    | nothing                                            |
| Needs you 3 | `needsYou: true`; the number is `needsYouJobs`     |
| In progress | `statuses` accepted, on the way, arrived, as today |
| Canceled    | `statuses` canceled                                |

Needs dispatch goes (its jobs are in Needs you). Paid goes (Status Done in the Filters drawer).

## What a row says

| Part             | Words                                                                                                                                                 |
| ---------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| Customer and job | "Kevin Brooks", "Car key · 88 Elm St". No customer name: "Car key · #1042", then the address if there is one                                          |
| When             | "3:00 PM", then "Today" or "Sat, Dec 19" (with the year when it is not this one)                                                                      |
| When, late       | red "Today, 40 min late", counted from `lateSince`: "2 h 5 min late" from an hour, "1 day late" from 24 hours                                         |
| When, no tech    | a job later today in Needs you: "Today, in 50 min", "Today, in 2 h 5 min"                                                                             |
| Tech             | avatar and name; "Removed person" as today; open with no tech "No tech yet"; closed with none "—"                                                     |
| Status           | Needs a tech (new, offered: warning), Accepted (neutral), On the way, Arrived (info), Done (success), Canceled (error). An urgent job adds "· Urgent" |
| Amount           | open: quote, "Quote", or "—" with none. Done: amount, "Paid" (B371: done counts as paid). Canceled: "No charge"                                       |

Bands: "Needs you", "Rest of today" ("Today" when no Needs you band shows), "Tomorrow", "Yesterday",
else the date. Each ends with "3 jobs · $565.00" from the API's `groups`.

## Row buttons: the existing flow each one uses

| `needsYou`   | Button      | What a press does                                                                                                                  | Shows only with                  |
| ------------ | ----------- | ---------------------------------------------------------------------------------------------------------------------------------- | -------------------------------- |
| `no_tech`    | Assign tech | Opens today's job drawer on its Choose a tech list (B255, `use-choose-tech.ts`: free techs, `assignJob`, Tech busy). Sends nothing | `job.assign`                     |
| `late`       | Call Carlos | A `tel:` link (`callUrl`) to `techPhone`                                                                                           | `techPhone` (API: `team.manage`) |
| `not_closed` | Call Carlos | The same: the web can't close a job for a tech, so asking the tech is the way                                                      | `techPhone`                      |
| none         | no button   |                                                                                                                                    |                                  |

A click on the row opens today's job drawer (`JobDrawer`), unchanged. Resend, cancel, edit, share and
correction stay in it. Mark paid is B373.

## Decisions (autopilot, small and reversible)

- **No date filter when the page opens**, as today, though the picture has a "Last 7 days" chip. A
  7 day start would hide a job not closed from last week and jobs with no tech in the days ahead,
  and Today's Review button (B346) counts on them being here. "Last 7 days" joins the Date choices:
  today and the 6 days before
- **Show older jobs** reads the next page by cursor and adds it under the rows. At the end of the
  Last 7 days (the picture) it drops only the start of that filter and keeps its end, tonight's
  midnight: the API lists the days ahead before earlier days, so without an end 25 jobs ahead would
  hide the older ones. The chip then reads "Up to today"; its x shows every day. That first ask has a
  `limit` of the rows held plus 25 (100 at most), so the list doesn't shrink. Other dates just end
- **Clear all** does what Clear filters does today: chips, view, search text and Insights drill. It
  shows when there is a chip. The view and the search text are not chips: their own control shows them
- **Open job stays open** when older jobs load. A filter, search, view or business change closes it,
  as today. A job that leaves the list (assigned in the Needs you view) closes its drawer, as today
- `needsYou` and the groups come from the API. The app only counts minutes for the words, with `useNow`
- A late job from yesterday reads "Mon, Dec 21, 1 day late": the day it starts, then how late
- The note says "from this week", "from this month", "from last month" for the other Date choices. While a new
  choice loads it keeps the words of the rows still on screen
- The Choose a tech list belongs to one job: another job in the drawer, or closing it, ends the list,
  and a late assign answer acts only on its own job's list
- A drawer opened by the mouse gives the focus back to that row's open button (the keyboard way in).
  With another job picked while it is open, to that job's row
- The view ids are `all`, `needs_you`, `moving` and `canceled`
- If the longer list past Last 7 days can't load, the held rows stay under the banner
- From 900 px the table keeps its columns and scrolls sideways in its card when the window has no
  room for them (B372), as at 900 px with the side menu open
- Words "Needs a tech" match Today (B346). Accepted stays Accepted, as in this picture
- `Segmented`, `Input` and `Icon` keep their component look (`design/v4/components.png`), not the
  slightly rounder shapes of the screen picture: one look for every page
- Cards show no tech, as in the picture; the drawer does

## New in `packages/ui/src/web` (apps can't style with classes)

- `FilterChips`: `note` ("Showing 8 of 128 jobs"), `chips` `{id, label, removeLabel, onRemove}[]`,
  `clear?` `{label, onClear}`. Chip look 321:2513: white pill, 1 px line, label and x. With a story
- `DataTableAction`: `href` instead of `onSelect`, drawn as `ButtonLink` (PR 684), so Call is a real
  link in the table and the cards
- `DataTableText`: each line stays on one line, cut with "…" (long names and addresses)

Build after PR 684 is merged into `pre-develop` and this branch: it has `ButtonLink` and also changes
`packages/ui/src/web/index.ts`, `packages/ui/AGENTS.md`, `apps/web/AGENTS.md` and `en.ts`.

## Kept as it is

The Insights drill (B266: URL, chip, body, business change drops it), search rules, the Filter jobs
drawer and its groups, first business with `job.view_all`, clean start on a business change, page
states and their words, `gcTime` 0, every `["jobs"]` invalidation, `useBusinessDay` for the zone and techs.
The old `Table` and `PagingFooter` in `features/ui` stay: other pages use them.

## Permissions

`job.view_all` as today; the API decides what is null (names, address, `techPhone`). The page hides
Assign tech without `job.assign` (display only; the API checks the call).

## Questions for Edan (`needs-edan`, not blocking)

- Should Jobs open on the last 7 days, as in the picture? Built: opens on all jobs, Needs you first
- Export in the picture: which jobs and columns? Today Export to Excel is a month of closed jobs, in
  Insights. Until then: no button here

## Touches

`apps/web/src/features/jobs`, `apps/web/src/i18n/en.ts`, `apps/web/AGENTS.md`,
`apps/web/src/features/ui/Drawer.tsx` (focus), `apps/web/test`, `packages/ui/src/web` (`FilterChips`, `DataTable*`, `Segmented`, door), `packages/ui/visual` pictures,
`packages/ui/AGENTS.md`. No tables.
