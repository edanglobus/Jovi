# Shape: The owner web on a phone (B415, B416)

Edan opened dev on an iPhone on 2026-12-22: "all the web get squeezed". The web is a desktop tool
(ADR 0016), but an owner will open it on a phone, so it must be usable there. Desktop does not change.

**Phone** is a window under 600 px. From 600 to 899 px B402 stays as it is (icon strip).
No route, table, permission or auth change.

## Menu (B415)

- No icon strip: the page gets the full width. The toolbar gets a menu button at its start,
  "Open menu", icon `menu`
- It opens the whole sidebar over the page, from the inline start, with the page dimmed behind:
  `NavSheet` in `@jovi/ui/web`, a Base UI Dialog like `Drawer` (focus trap, Escape, focus back)
- The sheet's button in the sidebar's top says "Close menu". It also closes on a picked item, Escape
  and a press on the dimmed page
- The open sheet is its own state: it never changes what the wide or the narrow sidebar remembers

## Pages (B416)

- `Table` (`features/ui`): each row is a block, one line per column, its header as the label.
  CSS only (`ui.css`), so all its pages get it. The Jobs page moves to the v4 cards in B345, Customers
  and Team in B348; this holds until then
- `PageHeader`: actions go under the title, not over it
- The Settle up menu opens from its button's start, as the button is at the start of the page there
- `Drawer` footer and calendar toolbar wrap (also when a wider window is too tight for them). The notifications panel is never wider than the screen
- Form fields are 16 px: iPhone Safari zooms into the page on focus when they are smaller
- The page's side padding is `space-lg`, and the browser's own 8 px frame around the page is gone

## Small choices (reversible, project instruction 8)

1. 600 px, not 900: a tablet or half a screen has room for the strip
2. A menu button, not a bottom tab bar: seven sections and Settings don't fit one, and it is what
   the web's own pieces give
3. No picture draws it. It uses only approved v4 pieces; Edan tweaks later (his 2026-12-18 rule)

4. A cell's label is read aloud too: some Safari versions drop table roles from `display: block`, and
   then the label is what names the value

## Out of scope

- The Jobs page's cards (B345), a phone layout of the calendar grid (it scrolls sideways), drawers'
  own redesign (B374)
