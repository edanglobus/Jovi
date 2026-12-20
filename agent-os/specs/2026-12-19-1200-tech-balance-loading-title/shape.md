# Shape: tech balance title while balances load (B289)

Source: #479 review (B283). `TechBalanceScreen` works out its title as
`personName(row?.techName ?? null)`: while balances load, fail, or the tech has no row, `row` is
null and the name is "Removed person" (before #479, "Former tech"). Only a loaded row with a
null name is a removed person (B283 rule: the id is there, the name is null).

## Today

- Loading, offline, failed with nothing read: the card shows `NotReady` (state words, Try again
  on failed) and no title, but the screen still builds the "Removed person" name. One later
  change to the screen would show it
- Loaded, and the list has no row for this tech (`listBalances` lists only techs with entries):
  the title reads "All settled with Removed person" for a person who is not removed

## The rule (view-model, not the screen)

A plain function in `money/owner-balances.ts`, tested in node, e.g.
`techBalanceHead(balances: readonly Balance[] | undefined, techId): TechBalanceHead | null`:

- `null` while nothing is read (loading, offline, failed): the screen shows today's `NotReady`
  state card, no title. This is the app's loading pattern (design `states-balances` Loading:
  the card shows the loading words, no name; `SettleUpScreen`, `HistoryScreen` do the same)
- Loaded with the tech's row: `title` = `techBalanceLabel(cents, personName(techName))`, `cents`
  = its balance, `row` for the settle dialog
- Loaded with no row for the tech: empty title (no design for it, so no new words), cents 0,
  no Close week, lines still shown

The screen reads the head and renders it; it no longer calls `personName` itself.

## Design

No new design. Loading, offline and failed keep `states-balances` (Loading, Error, Offline);
a loaded row keeps `owner-companion-balances`.

## Out of scope

- A name for a tech with no row (would need a new route or contract field)
- Other screens' loading words
