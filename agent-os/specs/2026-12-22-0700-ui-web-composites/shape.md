# Shape: web composites per design v4 (B343)

Backlog row B343. Umbrella spec `agent-os/specs/2026-12-22-0100-ui-shift-v4` (approved; Tables,
Motion lines in its `shape.md`), ADR 0022, B342 primitives
(`agent-os/specs/2026-12-22-0600-ui-web-primitives`). Designs: `design/v4/screens-ledger.png`
(web Jobs 303:1709: table, row menu, pagination), `design/v4/v0-release/web-jobs-empty.png`
(EmptyState), `design/v4/components.png` (Checkbox, Button).

## What we build

Six composites in `packages/ui/src/web/`, one file each, exported from `@jovi/ui/web`. Built on
Base UI (Dialog, Menu, Toast: focus trap, Escape, return focus, roles, keys) and TanStack Table
(`@tanstack/react-table`: rows, selection, pages). The vendors stay inside `packages/ui`: the
props are ours. Text props only: callers pass every string (no `t()` in `packages/ui`).

| Composite    | Props                                                                                                                                                                                                                                                                                                                             | Look (Ledger v4.4)                                                                                                                                                                                                                                                               |
| ------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `DataTable`  | `label`, `columns` `{id, header, cell(row), align?, width?}[]`, `rows` (memoized), `rowId(row)`, `selection?` `{selectAllLabel, rowLabel(row), selected?, onSelectedChange?}`, `pageSize?` (10), `page?`/`pageCount?`/`onPageChange?` (server pages), `pageLabel(page, count)`, `previousLabel`, `nextLabel`, `header?`, `empty?` | White card radius 12, header row 44 on `bg/page` with 12/500 labels, sticky; rows 64, hairlines, hover `bg/hover`, selected `bg/selected`; end-aligned cells for money; footer "Page 1 of N" + Previous/Next (secondary sm); table scrolls in its own box (sideways when narrow) |
| `Dialog`     | `title`, `description?`, `icon?`, `role?` dialog \| alertdialog, `open?`, `defaultOpen?`, `onOpenChange?`, `trigger?`, `children`, `footer?`                                                                                                                                                                                      | Centered white card radius 16, max 440 wide, padding 24, scrim ink at 40%, buttons end-aligned in the footer; max window height, scrolls                                                                                                                                         |
| `Drawer`     | `title`, `eyebrow?`, `closeLabel`, `open?`, `defaultOpen?`, `onOpenChange?`, `trigger?`, `children`, `footer?`                                                                                                                                                                                                                    | Full-height white panel at the inline end, 440 wide, 1 px start line, header with title and an X button, footer bar; slides in (off under reduced motion)                                                                                                                        |
| `Menu`       | `label` (names the trigger), `items` `{label, onSelect, icon?, destructive?, disabled?}[]`, `icon?` (trigger icon, `more`), `trigger?`, `defaultOpen?`                                                                                                                                                                            | Icon button 32 round; popup white radius 12, 1 px line, items 36 with 14/400 text, hover/highlight `bg/selected`, destructive in `status/danger`                                                                                                                                 |
| `Toast`      | `ToastProvider` `{label, closeLabel, timeout?, children}` and `useToast().show({title, description?, tone?})`                                                                                                                                                                                                                     | Bottom end stack, white card radius 12, 1 px line, tone dot like Badge, X to close, 5 s                                                                                                                                                                                          |
| `EmptyState` | `title`, `body?`, `icon?`, `children` (actions)                                                                                                                                                                                                                                                                                   | Centered; icon in a 56 round `bg/selected` tile, title 18/600, body 14 `text/secondary` max 420 wide, actions in a row                                                                                                                                                           |

Floating layers (Dialog, Drawer, Menu, Toast) share one shadow made from the ink token (no new
token; a later `shadow` token can replace it). The header checkbox selects every row on the
page; some picked shows it mixed (`aria-checked="mixed"`, minus icon), so `Checkbox` learns
`indeterminate`. New icon names: `more` (Lucide `ellipsis`), `briefcase` (empty jobs).

## Out of scope

Moving any app screen (B345+), sorting and column resize, row drag, the shell (B344), phone
composites (B350+), a `shadow` token.
