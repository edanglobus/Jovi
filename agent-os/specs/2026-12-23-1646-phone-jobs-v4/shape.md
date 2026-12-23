# Shape: phone Jobs in the new look (B505)

Part 5 of `../2026-12-23-0651-calendar-customers/` (approved by Edan 2026-12-23). Picture:
`design/v4/calendar-customers/phone-jobs.png` (Figma 405:7184). The web's Jobs table
(`../2026-12-22-2006-web-jobs-v4/`) reads the same API: same rules, not its screens.

**No API, contract or table change.** The app never decides what is late or who needs whom.

## Who sees what

| Person                                 | Reads                                | Shows                                     |
| -------------------------------------- | ------------------------------------ | ----------------------------------------- |
| Has `job.view_all` in the business     | `searchJobsTable` (needs that right) | groups with Needs you on top, every chip  |
| Everyone else in the business (a tech) | `searchJobs`, as today: own jobs     | one list, newest first; no Needs you chip |

The business shown is today's (`jobsBusiness`). A tech never calls `searchJobsTable`.

## The screen, top to bottom

1. **Title** "Jobs". The bookmark goes away: Saved sets opens from the filter sheet. The Customers
   button stays until B507 moves it to Me. The calendar button comes with B506, not before
2. **Search**: `Input` with the search icon, "Name, phone or address". The wait and the shortest text are
   today's. A job number still finds its job
3. **Chips**, one row that scrolls sideways: All, Needs you with its count (`needsYouJobs`; no number at 0),
   In progress, Canceled, then one per pick of the filter sheet, then Filters (with its count)
4. **Groups** (`job.view_all`): one card per group of the API, in its order, with the API's count on the band:
   Needs you, Rest of today ("Today" when nothing needs you), Tomorrow, "Sat, Dec 26", Yesterday, earlier days.
   The next page loads at the end of the list; its rows join the group they belong to

| Row               | Title                                               | Line                                                                                                          | End                                            |
| ----------------- | --------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- | ---------------------------------------------- |
| Needs: no tech    | "Kevin Brooks, Car key"; no name: "Car key · #1042" | "3:00 PM, no tech yet"; other day "Dec 26, 3:00 PM, no tech yet" (warning)                                    | Assign, opens "Who should take it?"            |
| Needs: late       | the same                                            | "Carlos is 40 min late" (error); before the start "Carlos, on the way for 1 h 5 min" (warning), by `lateNote` | Call, the phone's own app                      |
| Needs: not closed | the same                                            | "Dec 21, Mike didn't close it" (warning)                                                                      | Call                                           |
| Any other         | the same                                            | "5:15 PM, Dani, Accepted"; no tech: without the name                                                          | open: "Quote $130"; done: "$185"; else nothing |
| A tech's own      | the same                                            | "Dec 10, 3:00 PM, Accepted"                                                                                   | done: "$185"                                   |

A tap on the words opens what it opens today (`jobRowRoute`).

## Rules

- **Chips**: All, Needs you, In progress and Canceled are one choice. In progress is `on_the_way` and
  `arrived`; Needs you is the API's `needsYou`; Canceled is the sheet's Canceled. Pressing one drops the
  sheet's status and keeps its date, tech and payment. Show, or picking a saved set, goes back to All or
  Canceled, so "Show N jobs" is always the number that follows
- **Search** looks in every day under the chip and the picks that are on
- **Assign** shows only when `whoTakesItRoute` gives a route; **Call** only when the API sent `techPhone`
  (null without `team.manage`, or none saved). Else the row has no button. Never both
- **Fresh**: the list is read again when the tab or the app comes to the front. A failed reload keeps the
  list, unless the right is gone (403, 404): then no name stays on screen. The minutes late count from the last read
- **Line over the list** ("23 jobs", "$2,980 total", done jobs' money): a tech always has it, as today; the owner only with
  a search, a chip or a pick on, as the picture has none

## States

Loading, offline and failed as today. Empty: with a search, chip or pick on "No jobs match" and Clear
filters (it clears all three); Needs you alone "Nothing needs you right now"; nothing on "No jobs yet", no button.

## Where it lives

- `features/search`: `jobs-tab.ts` (new, plain: chips, what to ask, groups, row words and buttons), `jobs-read.ts` (one page, a refusal); `search.ts` keeps
  the picks and saved sets; `use-jobs-list.ts` picks the route and keeps the `jobsSearch` key first (a share
  change reads it again); `JobsList.tsx` gets thin, its rows in `components/JobGroup.tsx`
- `sheetHandoff` (an iPhone can't open a sheet while another closes) moves from `board` to `shell`, for
  filters to Saved sets
- `@jovi/shared` `jobs-table.ts`: `onePage`, the group's kind (rest of today, tomorrow...) and its day text, moved
  from `apps/web/src/features/jobs/table.ts`, which uses them from there, with the length words' rule (`spanOf`). No change on the web
- `@jovi/ui`: `FilterChips` (new, story): `label`, `chips` `{id, label, on}[]`, `onPress(id)`. `GroupCard` gets `count?` (a string
  at the end of the band). `Input`, `ListRow` and `Button` as they are

## Decisions (Claude's, easy to change)

- A tech keeps their own list: the parent names only `searchJobsTable`, which refuses them
- "Quote $130" in one line instead of two, so `ListRow` stays as PRs 821 and 822 leave it. "Paid" waits for
  B373: today the API can't say that a done job is not paid
- Money shows its cents when there are any ("Quote $129.50"), also in the totals line: it is never rounded away
- A refused read (403, 404) is the query's answer, not its error, so the old list can't come back when the next read
  gets no answer. A list leaves memory with the filters that showed it
- A page refused while scrolling takes the pages before it off too. Another business or person starts with no search
  and no picks; Needs you is ignored once `job.view_all` is taken away
- One list for every state, so the search box keeps its keyboard while an answer loads
- Rows that open keep `ListRow`'s chevron; the search box keeps `Input`'s corners
- `ChoiceChips` is a form field with its label shown and wraps, so the scrolling row is its own part
- The filter sheet and Saved sets keep their v3 look (B354)
- The status word keeps its capital letter: one word everywhere (B481)

## Out of scope

Unpaid and Mark paid (B373), the calendar and its button (B506), Customers on Me (B507), a business
picker (B41), live updates while the tab stays open.
