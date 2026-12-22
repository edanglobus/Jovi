# Acceptance: DataTable groups (B372)

Each line becomes one test with the same words. Sources in brackets: `Rule` = "Tables" and "Jobs
table" in the ui-shift-v4 `shape.md`, `Table` = `jobs-table.png`, `Open` = `jobs-table-job-open.png`,
`Small` = `jobs-table-small-screen.png`, `Gate` = the ui-shift-v4 `acceptance.md`, `Shape` = a
technical choice in this folder's `shape.md`.
Tests: `packages/ui/src/web/DataTable.test.tsx` (happy-dom), `packages/ui/visual/keys.spec.ts`
(real browser), `packages/tokens/src/contrast-pairs.test.ts`.

## Titles, every table

- [x] Given any DataTable, then the column label row is 40 px, white (`bg-bg-surface`) and sticky,
      with 11 px Medium capitals, 5% letter spacing and `text-text-tertiary`, and the header text
      itself is not changed to capitals [Rule, Table; replaces the B343 header line]
- [x] Given any DataTable, then body rows are 56 px with a hairline and hover `bg-bg-hover`
      [Table; replaces the B343 row line]

## Groups

- [x] Given `groups`, then each group is its own `<tbody>`, in the order given, led by a
      `<th scope="rowgroup">` over all columns with the title and the total, then its rows
      [Rule, Table]
- [x] Given a group band, then it is 48 px on `bg-bg-selected`, the title 16 px Semi Bold
      `text-text-primary`, the total 13 px Medium `text-text-secondary` at the end [Rule, Table]
- [x] Given a group without `total`, then the band shows only the title [Shape]
- [x] Given a group with no rows, then its band does not show; given every group is empty and
      `empty`, then `empty` shows instead of the table [Shape]
- [x] Given `groups` with more than 10 rows, then every row shows and there is no Previous or Next
      [Rule "Show older jobs replaces page numbers"]
- [x] Given `groups` and `selection`, then the header checkbox picks the rows of every group [Shape]

## Totals strip

- [x] Given `totals`, then each item shows its label and value above the column labels, a success
      value in `text-money-positive`, a warning value in `text-status-warning`, and `short` does
      not show [Table]

## Two-line cell

- [x] Given `DataTableText` with `top` and `bottom`, then `top` is 14 px Medium `text-text-primary`
      and `bottom` is 13 px Regular `text-text-tertiary` [Rule]
- [x] Given `tone="error"` or `tone="warning"`, then only the last line is `text-status-danger` or
      `text-status-warning`; with no `bottom` that is `top` [Rule, Table, Small]
- [x] Given `muted`, then `top` is Regular `text-text-tertiary` [Table "No charge"]

## Open a row

- [x] Given `rowOpen`, when a row is clicked, then `onOpen` is called once with that row [Rule]
- [x] Given `rowOpen`, when a button, link or checkbox inside the row is clicked, or an item of a
      menu opened from the row, then `onOpen` is not called [Rule, one job per control]
- [x] Given `rowOpen`, then each row has one button named `label(row)`, and a click on it calls
      `onOpen` once with that row [Gate, reachable without a mouse]
- [x] Given `openId`, then only that row is `bg-bg-brand-subtle`, also on hover, and only its open
      button has `aria-current="true"` [Rule, Open]
- [x] Given `openId` changes, then the rows stay in place and the new row is marked [Rule "the list
stays usable"]
- [x] Given a checked row, then it is `aria-selected` and `bg-bg-brand-subtle` [Rule; replaces the
color in the B343 selection line]
- [x] Given no `rowOpen`, then rows have no open button and a click does nothing [B343 callers]
- [x] Given Tab to a row's open button, then the row shows the focus ring, and Enter opens it (real
      browser) [Gate]
- [x] Given Shift+Tab in a table that scrolls down, then the focused row is never under the sticky
      labels (real browser) [Gate]
- [x] Given a click on a disabled Button inside a row, then the row does not open, in the table and
      in the cards (real browser) [Rule, one job per control]

## Row button

- [x] Given `rowAction`, when `forRow(row)` returns an action, then the last cell shows a secondary
      sm Button with `label`, named `name`, without hover; when it returns null, the cell is empty
      [Rule, Table]
- [x] Given a click on the row button, then `onSelect` is called once and `onOpen` is not [Rule]
- [x] Given `busy`, then the button is `aria-disabled`, keeps focus, and a click does not call
      `onSelect` [Shape, no double send]
- [x] Given `rowAction`, then its column header shows no text but has `columnLabel` for screen
      readers; given no `rowAction`, then there is no such column [Table, Open]

## Load older

- [x] Given `loadMore`, then the footer shows a tertiary Button with `label`, and a click calls
      `onLoad` once [Rule, Table]
- [x] Given `loadMore.loading`, then the button is `aria-disabled` and `aria-busy`, keeps focus, and
      a click does not call `onLoad` [Shape, no double load]
- [x] Given `footerNote` and no `loadMore`, then the note shows and no button; given neither, then
      no footer [Table]
- [x] Given no rows, `empty`, and `loadMore` or `footerNote`, then the footer stays under `empty` and
      works, at any width, and the button keeps focus when the older rows arrive [Shape, the last
days can be empty while older jobs exist]
- [x] Given `rows` without page props, then every row shows, with no Previous or Next [Shape, B347]
- [x] Given `rows` with page props, then the B343 page tests still pass as written [Shape]

## Under 900 px

- [x] Given a window of 899 px, `groups` and `card`, then there is no `<table>`: each group is a
      section named by its title, with its band and a list of its rows; at 900 px the table shows
      [Rule, Small]
- [x] Given a card row, then it shows `start`, `end`, `note` and `status`, and its row button when
      `forRow(row)` returns one [Small]
- [x] Given cards with `rowOpen`, then click, open button, `openId` and the row button work as in
      the table [Rule, Small]
- [x] Given cards and `totals`, then only `short` shows, above the first card [Small]
- [x] Given cards with `loadMore`, `footerNote` or page props, then the footer shows under the last
      card and works as in the table [Rule]
- [x] Given `rows` and `card`, then the rows are in one card, a list named by `label`, with no band
      [Shape, B347]
- [x] Given no rows and `empty`, then `empty` shows under 900 px too [Shape]
- [x] Given no rows and no `empty`, then no card is drawn under 900 px [Shape]
- [x] Given no `card`, or `selection`, then the table stays under 900 px in its sideways scroll box
      [B343 callers]
- [x] Given the window crosses 900 px, then the view changes without a reload [Rule]

## Contrast

- [x] Given the contrast pairs, then they hold `text/primary`, `text/secondary`, `text/tertiary`,
      `status/danger` and `status/warning` as text on `bg/surface`, `bg/hover` and
      `bg/brand-subtle`, and every pair meets WCAG AA [Gate]

## Stories and screenshots (review check, not a unit test)

- New `Web/DataTable` stories: groups with totals, a row button, late, unpaid and "Show older jobs"
  (next to `jobs-table.png`); a row open (`jobs-table-job-open.png`); the first story again at
  390 px wide (`jobs-table-small-screen.png`)
- `web-datatable--jobs` is made again for the new titles, rows and checked color, and looked at by
  eye. No other baseline changes

## Permissions

- None: no route, no data, no role. UI only. The caller passes a row button only when the API
  allows the action

## Out of scope

- See `shape.md`
