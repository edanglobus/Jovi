# Acceptance: web composites per design v4 (B343)

Each line becomes one test with the same words. Tests: `packages/ui/src/web/<Name>.test.tsx`
(server markup, and `happy-dom` for clicks), `packages/ui/src/web/door.test.ts`; keys, focus
trap and Escape in a real browser: `packages/ui/visual/keys.spec.ts` (CI job `visual`).

## Door

- [x] Given `@jovi/ui/web`, then it exports `DataTable`, `Dialog`, `Drawer`, `Menu`,
      `ToastProvider`, `useToast` and `EmptyState`, and each has a `Web/<Name>` story file next to
      it (`Toast` for the toast pair)

## Checkbox

- [x] Given `indeterminate`, then the box is `aria-checked="mixed"`, filled, with the minus icon

## DataTable

- [x] Given `label`, columns and rows, then a `<table>` named by the label shows one header cell
      per column and one row per row, each cell from `cell(row)`
- [x] Given the table, then the header row is 44 px, sticky at the top, on `bg-bg-page` with
      12/500 labels, and body rows are 64 px with a hairline, hover `bg-bg-hover`
- [x] Given a column with `align: "end"`, then its header and cells are end-aligned
- [x] Given a wide table in a narrow card, then the table sits in its own scroll box (sideways,
      and down when the card's height is capped) so the sticky header sticks there
- [x] Given a column `width`, then its header cell has that width in px
- [x] Given `selection`, then each row has a checkbox named by `rowLabel(row)`, and a click
      calls `onSelectedChange` with that row's id and marks the row `aria-selected` and
      `bg-bg-selected`
- [x] Given `selection`, when some rows on the page are picked, then the header checkbox (named
      `selectAllLabel`) is mixed; a click on it picks every row on the page; a click when all are
      picked clears them
- [x] Given more rows than `pageSize`, then only one page shows, the footer says
      `pageLabel(1, count)`, Previous is disabled on the first page, and Next shows page 2
- [x] Given the table keeps its own pages, when `pageSize` changes later, then the new size
      applies
- [x] Given `pageCount` and `page` (pages from the API), then the rows are shown as given and
      Next calls `onPageChange` with the next page
- [x] Given no rows and `empty`, then the `empty` node shows instead of the body and no footer

## Dialog

- [x] Given `open` and `title`, then a `role="dialog"` named by the title and described by
      `description` shows, with `children` and `footer`; given `role="alertdialog"`, then that role
- [x] Given a `trigger`, when it is clicked, then the dialog opens and `onOpenChange` gets true
- [x] Given a short or zoomed window, then the card is at most the window's height and
      scrolls, so the footer buttons stay reachable
- [x] Given an open dialog, when Escape is pressed, then it closes and focus returns to the
      trigger; Tab stays inside it (real browser)

## Drawer

- [x] Given `open`, `title` and `eyebrow`, then a modal `role="dialog"` named by the title sits
      at the inline end, 440 px wide, with a close button named `closeLabel`, the body and the
      `footer`
- [x] Given a click on the close button, then `onOpenChange` gets false
- [x] Given an open drawer, when Escape is pressed, then it closes and focus returns to the
      trigger; Tab stays inside it (real browser)

## Menu

- [x] Given `label="Job actions"` and items, then a button named "Job actions" with
      `aria-haspopup="menu"` shows the `more` icon, and a click opens a `role="menu"` with one
      `role="menuitem"` per item
- [x] Given a click on an item, then its `onSelect` is called and the menu closes; a
      `destructive` item uses `text-status-danger`, a `disabled` item is not called
- [x] Given the menu button focused, when Enter or ArrowDown is pressed, then the menu opens
      with the first item focused, arrows move, Escape closes it and focus returns (real
      browser)

## Toast

- [x] Given `ToastProvider label="Notifications"`, then a region named "Notifications" is a
      polite live region
- [x] Given `useToast().show({ title, description, tone })`, then the toast shows its title,
      description and the tone's dot, with a close button named `closeLabel` that removes it
- [x] Given a render after a toast shows, then `useToast().show` is the same function (safe in
      effect deps)

## EmptyState

- [x] Given `title`, `body`, `icon` and an action, then a heading with the title, the body
      text, the icon in a round 56 px tile (hidden from screen readers) and the action show,
      centered
- [x] Given no icon and no body, then only the title and the actions show

## Stories and screenshots

- Review check (not a unit test): new `web-*` story screenshots in `visual/__screenshots__`,
  looked at by eye next to `design/v4/screens-ledger.png` and `web-jobs-empty.png`; the B342
  and phone baselines do not change, except `web-checkbox--states` if its story gains the mixed box

## Permissions

- None: no route, no data, no role. UI only

## Out of scope

- Moving app screens (B345+), sorting, column resize, the shell (B344), phone composites
