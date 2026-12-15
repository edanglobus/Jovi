# Shape: History empty state on web (B215)

## Scope

The owner web's **History** page (`/insights/history`, B189) shows the design 07 **Empty** state
when the business has no month with a job yet, instead of an "All time" chip over an empty
table (PR #289 AI review). Design: `design/web/07-reports-and-payroll-owner-and-dispatcher`
Empty (Figma `130:11381`, approved 2026-12-13): the page header (with Export) above a card with
the chart icon, "No collected revenue in this period" and "Revenue and pay are calculated from
collected jobs." Same rule as the phone's History (B71: "Given no month with a job, when the
screen loads, then it shows the History Empty state"). Product spec F12 (Monthly archive);
v0-acceptance "F9, F12" (the page shows the API's numbers).
Read only. **No API, contract or DB change**: `listHistoryMonths` (B71) as is.

## Routes used (existing only)

| Method | Path                 | Access      | Used for                                  |
| ------ | -------------------- | ----------- | ----------------------------------------- |
| GET    | `/v1/history/months` | `signed_in` | `listHistoryMonths` (B71): `months`, jobs |

## The rule

- **Empty** = the answer's `months` is empty, or no month has `jobsDone` above 0 (the API answers
  every month since the business was created, even with 0 jobs, so a new business gets one or
  more `$0` months). Decided in plain `.ts` (`archive.ts`, `archiveEmpty(months)`), fed to
  `insightsState` as `isEmpty` in `hooks/use-archive.ts`
- **Empty shows**: header as today (title, subtitle, Export to Excel by the same actions as B211,
  as the 07 Empty frame keeps Export CSV), then `EmptyState` (icon `chart`, title
  `insights.empty`, body `insights.historyEmptyBody`). **No year chips, no table**
- **Offline or Couldn't refresh with an empty answer held**: the banner, then the empty state
  (no chips, no table), as with months held
- Once any month has a job, the page is B189's table again; a single month with no jobs among
  others still reads "$0" and "0" (B189 line kept)

## Decisions (autopilot, small and reversible)

- **Words**: title reuses `insights.empty` (07's "No collected revenue in this period"); body is
  the first sentence of 07's body, new key `insights.historyEmptyBody`. 07's second sentence
  ("Choose a different date range.") and its **Change date range** button are left out: History
  has no date range to change. A button for this state is a product choice (Out of scope)
- **Same rule as the phone** (B71 `archive.ts`: no month with a job), so web and phone agree
- `ArchivePanel` stays hook free; the empty flag comes from `useArchive`

## Out of scope

- **An action button on the History empty state** (for example "New job" or "Go to This month"):
  no approved frame shows one for History; candidate needs-edan question
- Any API change (an empty `months` list for a business with no jobs), the phone's History,
  This month's empty state (B106), Compare periods
