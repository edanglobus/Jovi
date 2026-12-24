# Shape: web placeholder contrast, and the way back from an empty table page (B444, web part)

Two follow-ups from the reviews of PRs 681 and 698. No route, contract, table, permission or new text.
Nothing uses the DataTable's page props (`pageLabel`) today, so that part stays tiny.

## Placeholder color

`Input` and `Textarea` of `@jovi/ui/web` use `text/placeholder` (`#9A9FA8`), about 2.7:1 on white. WCAG AA asks 4.5:1.

- Both take `placeholder:text-text-quaternary` (`#6F7682`, 4.58:1 on white), as the phone `Input` does
- The pair `text/quaternary` on `bg/surface` is already in `contrast-pairs.ts`, so CI checks it: no new pair. It
  passes on white only, and both fields are always `bg-bg-surface`, also on a gray page
- These two are the only places that use the token. Search boxes (`PageSearch`, `JobsToolbar`) are the same `Input`.
  `PasswordInput` wraps it; `Select` and `CodeInput` have no placeholder
- The token `text/placeholder` keeps its value: it copies a Figma variable (node 287:36, pinned in `dtcg.test.ts`).
  `packages/tokens/AGENTS.md` gets one line: don't use it for text, it fails AA

## An empty later page

`DataTable` with `empty` and no rows drops the whole pages footer. When the last row of page 3 goes away, page 3 is
empty and there is no Previous. The API's `pageCount` may have shrunk too, even to 1 or 0, and `footerOf` also hides
the footer at `count <= 1`, so both checks need the page number.

| Page shown | Rows | `empty` | Footer                                         |
| ---------- | ---- | ------- | ---------------------------------------------- |
| 1          | none | given   | none, as today                                 |
| 1          | some | any     | as today: only with more than one page         |
| 2 or later | none | any     | the same footer: Previous works, Next as today |
| 2 or later | some | any     | the same footer, also if `pageCount` is 1      |

- The label never says "Page 3 of 2": the count it gets is at least the page shown
- Previous goes one page back, or to the last page there is when `pageCount` shrank more (TanStack does this)
- Same under 900 px (`card`). Only pages from the API (`page`, `pageCount`) can get here: the table's own pages
  already step back to the last page with rows

## Visual baselines (`packages/ui/visual/__screenshots__`)

Three change, only in the placeholder's gray: `web-input--states`, `web-dialog--open`, `web-drawer--new-job-more`.
The change may sit under the 1% limit, so the `visual` job can stay green with old pictures: update them on purpose.
`web-datatable--*` don't change (no story has an empty later page), and no story is added.

## Decided by autopilot (small, easy to change)

- `text/quaternary` instead of a darker `text/placeholder`: the same answer as on the phone, and Figma's token stays

## Touches

`packages/ui/src/web` (`Input`, `Textarea`, `DataTable`), `packages/ui/visual/__screenshots__` (the three above),
`packages/tokens/AGENTS.md`. No DB tables. Not `packages/ui/src/components`: PRs 901 and 902 are open there.
