# Acceptance: web composites per design v4 (B343)

Each line becomes one test with the same words. Tests: `packages/ui/src/web/<Name>.test.tsx`
(server markup, and `happy-dom` for clicks), `packages/ui/src/web/door.test.ts`; keys, focus
trap and Escape in a real browser: `packages/ui/visual/keys.spec.ts` (CI job `visual`).

## Door

- [ ] Given `@jovi/ui/web`, then it exports `DataTable`, `Dialog`, `Drawer`, `Menu`,
      `ToastProvider`, `useToast` and `EmptyState`, and each has a `Web/<Name>` story file next to
      it (`Toast` for the toast pair)

## Checkbox

- [ ] Given `indeterminate`, then the box is `aria-checked="mixed"`, filled, with the minus icon

## DataTable

- [ ] Given `label`, columns and rows, then a `<table>` named by the label shows one header cell
      per column and one row per row, each cell from `cell(row)`
- [ ] Given the table, then the header row is 44 px, sticky at the top, on `bg-bg-page` with
      12/500 labels, and body rows are 64 px with a hairline, hover `bg-bg-hover`
- [ ] Given a column with `align: "end"`, then its header and cells are end-aligned
- [ ] Given `selection`, then each row has a checkbox named by `rowLabel(row)`, and a click
      calls `onSelectedChange` with that row's id and marks the row `aria-selected` and
      `bg-bg-selected`
- [ ] Given `selection`, when some rows on the page are picked, then the header checkbox (named
      `selectAllLabel`) is mixed; a click on it picks every row on the page; a click when all are
      picked clears them
- [ ] Given more rows than `pageSize`, then only one page shows, the footer says
      `pageLabel(1, count)`, Previous is disabled on the first page, and Next shows page 2
- [ ] Given `pageCount` and `page` (pages from the API), then the rows are shown as given and
      Next calls `onPageChange` with the next page
- [ ] Given no rows and `empty`, then the `empty` node shows instead of the body and no footer

## Dialog

- [ ] Given `open` and `title`, then a `role="dialog"` named by the title and described by
      `description` shows, with `children` and `footer`; given `role="alertdialog"`, then that role
- [ ] Given a `trigger`, when it is clicked, then the dialog opens and `onOpenChange` gets true
- [ ] Given an open dialog, when Escape is pressed, then it closes and focus returns to the
      trigger; Tab stays inside it (real browser)

## Drawer

- [ ] Given `open`, `title` and `eyebrow`, then a modal `role="dialog"` named by the title sits
      at the inline end, 440 px wide, with a close button named `closeLabel`, the body and the
      `footer`
- [ ] Given a click on the close button, then `onOpenChange` gets false
- [ ] Given an open drawer, when Escape is pressed, then it closes and focus returns to the
      trigger; Tab stays inside it (real browser)

## Menu

- [ ] Given `label="Job actions"` and items, then a button named "Job actions" with
      `aria-haspopup="menu"` shows the `more` icon, and a click opens a `role="menu"` with one
      `role="menuitem"` per item
- [ ] Given a click on an item, then its `onSelect` is called and the menu closes; a
      `destructive` item uses `text-status-danger`, a `disabled` item is not called
- [ ] Given the menu button focused, when Enter or ArrowDown is pressed, then the menu opens
      with the first item focused, arrows move, Escape closes it and focus returns (real
      browser)

## Toast

- [ ] Given `ToastProvider label="Notifications"`, then a region named "Notifications" is a
      polite live region
- [ ] Given `useToast().show({ title, description, tone })`, then the toast shows its title,
      description and the tone's dot, with a close button named `closeLabel` that removes it

## EmptyState

- [ ] Given `title`, `body`, `icon` and an action, then a heading with the title, the body
      text, the icon in a round 56 px tile (hidden from screen readers) and the action show,
      centered
- [ ] Given no icon and no body, then only the title and the actions show

## Stories and screenshots

- Review check (not a unit test): new `web-*` story screenshots in `visual/__screenshots__`,
  looked at by eye next to `design/v4/screens-ledger.png` and `web-jobs-empty.png`; the B342
  and phone baselines do not change, except `web-checkbox--states` if its story gains the mixed box

## Permissions

- None: no route, no data, no role. UI only

## Out of scope

- Moving app screens (B345+), sorting, column resize, the shell (B344), phone composites
