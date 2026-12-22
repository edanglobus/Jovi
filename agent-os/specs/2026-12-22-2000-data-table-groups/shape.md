# Shape: DataTable groups (B372)

Backlog row B372. Umbrella spec `agent-os/specs/2026-12-22-0100-ui-shift-v4` (approved; "Tables"
and "Jobs table" in its `shape.md`), ADR 0022. Builds on B343
(`agent-os/specs/2026-12-22-0700-ui-web-composites`) and the white Button (B364). Pictures, picked
by Edan: `design/v4/jobs-table.png` (Figma 327:2679), `jobs-table-job-open.png` (327:3255),
`jobs-table-small-screen.png` (327:3868).

Only the shared component, its stories and pictures. No screen uses `DataTable` yet: B345 (Jobs),
B347 (Money) and B348 (Customers, Team) build on this. No route, no table, no contract change.

## Props

Everything from B343 stays. Text props only: callers pass every string. New:

| Prop         | Shape                                                                      | For                                                                                     |
| ------------ | -------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| `groups`     | `{id, title, total?, rows}[]`, instead of `rows`                           | Needs you, Rest of today, each day. The caller (API) picks the group and writes `total` |
| `loadMore`   | `{label, onLoad, loading?}`                                                | "Show older jobs". Leave out when there is no more                                      |
| `footerNote` | `string`                                                                   | "8 of 8 jobs from the last 7 days"                                                      |
| `totals`     | `{items: {label, value, tone?}[], short}`, `tone` success \| warning       | The strip on top; `short` is its one line under 900 px                                  |
| `rowOpen`    | `{label(row), onOpen(row), openId?}`                                       | Click opens the job; `openId` is the row open beside the list                           |
| `rowAction`  | `{columnLabel, forRow(row)}` -> `{label, name, onSelect, busy?}` or `null` | Assign tech, Call, Mark paid. `name` is read aloud: "Assign tech to Kevin Brooks"       |
| `card`       | `(row) => {start, end?, note?, status?}` (nodes)                           | The row under 900 px. Without it the table stays and scrolls sideways                   |

New export `DataTableText` `{top, bottom?, tone?, muted?}`: the two-line cell, because apps cannot
style with classes. `tone` error (late) or warning (unpaid) colors the last line; `muted` grays
`top` ("No charge"). The same node works in a cell and in `card`.

Three ways to show rows, kept apart by types, so a wrong mix does not compile:

1. `rows` + page props (today's callers, unchanged): Previous and Next
2. `rows` + `loadMore?` / `footerNote?`: every row shows, no pages (cursor lists in B347, B348)
3. `groups` + `loadMore?` / `footerNote?`: groups never split over pages

With a job open, the picture drops the button column and shows only the tech's avatar. The caller
does that: it leaves out `rowAction` and passes other `columns`.

## Look (measured in the pictures, line included)

| Part                | Look                                                                                                                                  |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| Column labels       | 40 high, white, 11/500 capitals (CSS, not the string), 5% spacing, `text/tertiary`, sticky. **Every table**                           |
| Group band          | 48 high, `bg/selected` (gray/100), title 16/600 `text/primary`, total 13/500 `text/secondary` at the end                              |
| Row                 | 56 high, hairline, hover `bg/hover`. Edge cells sit 20 px from the card's edge                                                        |
| Open or checked row | `bg/brand-subtle` (brand/25). Gray/100 is now the band's color                                                                        |
| `DataTableText`     | `top` 14/500 `text/primary`, `bottom` 13/400 `text/tertiary`, tabular numbers                                                         |
| Row button          | Button secondary sm, always visible, last column, end-aligned                                                                         |
| Totals strip        | Above the labels: label 12 `text/tertiary`, value 16/600; success is `money/positive`, warning `status/warning`                       |
| Footer              | 56 high: note 13 `text/tertiary`, `loadMore` as Button tertiary sm at the end                                                         |
| Under 900 px        | One white card per group, 12 px apart, band 48. `start` and `end` on top, then `note` and `status`: one line, or two beside a button  |

## Decisions

- **Changes B343**: labels lose the `bg/page` fill and 12/500 at 44 px; rows go from 64 to 56; a
  checked row goes from `bg/selected` to `bg/brand-subtle`. The B343 tests for these three change
  with it, because the "Titles never look like data" rule is for every table
- **900 px is the window, not the card**: with a job open at 1440 the table is about 715 wide and
  the picture still shows a table, so a container query would be wrong. `matchMedia` renders the
  table or the cards, never both, so no control is in the page twice
- **Opening by keyboard**: each row has one real button, seen only on focus as a ring on the row.
  A click on the row is the mouse shortcut. The row itself gets no `role` or `tabindex`
- `aria-current` marks the open row. `aria-selected` stays for checkboxes only
- With `selection` the table stays under 900 px: no list with checkboxes is drawn as cards
- 11 and 13 px are not tokens: arbitrary classes in the one shared file, as `SidebarCard` does

## Out of scope

- The Jobs page, filter chips, "Showing N of M", the Jobs subtitle (B345); Mark paid (B373); the
  job panel (B374)
- Sorting, collapsing groups, sticky group bands, virtual rows
- First load skeletons and errors: the page shows them, as now
- Row press to 97% and first-load rise (umbrella "Motion and feel"): not in this row's list
