# Shape: Saved sets picker on the phone Jobs tab (B199)

## Scope

Item row: "Jobs search: saved set picker behind the bookmark (F10; from B153); no 'owed to you'
total (Edan #267)". B153 stores and lists saved filter sets (`listSavedFilters`, `saveFilters`)
and saves from the filter sheet's `Save as` toggle; the bookmark button waited for a design.
This item adds the bookmark button and the Saved sets sheet it opens. Phone only: no new route,
no table, no change in `apps/api`.

Source: `reference/product-spec.md` F10 ("Saved filters ... saved filters are data per business").

Designs:

- `design/mobile/new-new-job-extras-sign-out-and-notices/jobs-saved-sets-sheet.png` (N.6,
  approved 2026-12-18, Figma `209:8942`): sheet "Saved sets", "Filters you use often, one tap
  away.", one row per set (bookmark icon, name, a summary line such as "Tech: Mike · This week",
  chevron), button "+ Save current filters", hint "Swipe left on a set to rename or delete it."
  Note: "Behind the bookmark on Jobs. Up to 10 sets per person."
- `design/mobile/search-and-filters-shared/search-and-filters-jobs-filtered.png`: the bookmark is
  a plain icon button on the Jobs title row, right side

## What exists (B153)

- `apps/mobile/src/features/search`: `JobsList`, `FilterSheet`, `use-filter-sheet.ts` (lists
  saved sets under the query key `["savedFilters", businessId]`, saves), `search.ts`
  (`SearchPicks`, `saveName`, `savedFiltersOf`, `saveToggle`, `pressShow`, labels)
- `TabScreen` (`features/shell`) draws the title; its `action` slot sits under the title (Jobs:
  Customers link). It has no slot on the title row
- `@jovi/ui` `IconButton` draws only `chevron-back`

## Phone

- **Bookmark button**: `TabScreen` gets a `titleAction` slot on the title row (right side). The
  Jobs tab passes an `IconButton` with a new `bookmark` icon, label "Saved sets", that opens the
  sheet. Every member sees it (B153: every member may save)
- **Icons** in `@jovi/ui`: `bookmark` and `chevron-forward` (mirrored `chevron-back`), drawn as
  the Figma `Icon/bookmark` and `Icon/chevron-right`, through a small `Icon` used by `IconButton`
  and the sheet rows
- **Saved sets sheet** (`features/search/components/SavedSetsSheet.tsx`): title, subtitle, rows
  in the API order (last changed first). Row: bookmark icon, set name, summary, chevron
- **Summary line** (`search.ts`, plain function): parts joined by " · ", in the order tech,
  status, payment, date: "Tech: <name>", "Status: <Open | Done | Canceled>", "Payment: <Cash ...>",
  then "This week" / "This month" / "Last month", or "Any time" when the set has no date
- **Pick a set**: the set's filters become the list's picks (`picksOf(set, techs)`, the reverse
  of `savedFiltersOf`), the sheet closes, the search text stays. The date stays relative: "This
  week" means the week it is used. Tech name from the calendar techs the filter sheet already
  loads; a tech id not among them keeps its id and the chip reads "Technician". Statuses map back
  to Open / Done / Canceled (sets are saved from these picks). One pick per group, as the
  filter sheet (B27 single pick): the filter sheet is the only place that saves sets, so a set
  holds one tech, one payment and one chip's status list. A set holding more (no writer today)
  keeps the first tech and payment and no status pick; multi-pick waits for a design
- **Save current filters**: saves the list's current picks with `saveFilters`, name =
  `saveName(picks)` (as the toggle, e.g. "Dani · cash"; same name replaces, as B153), then the
  rows refresh (invalidate `["savedFilters", businessId]`). Hidden when nothing is picked (a save
  needs one filter). 422: "You keep 20 saved filters already"; other failures: the B153 save
  failed text. The sheet stays open on a failure
- **No sets** (or the list not loaded yet, or it failed): only the title, subtitle and button
  show. No designed state for these; nothing invented
- The rename and delete hint is not shown: rename and delete are not built here (Out of scope),
  and the hint would promise them
- Screen thin: summary, `picksOf`, save body and button rule in plain `.ts` (vitest); text through
  `t()` in `i18n/en.ts`

## Touches

`apps/mobile/src/features/search`, `apps/mobile/src/features/shell`,
`apps/mobile/src/app/(tabs)/jobs.tsx`, `apps/mobile/src/i18n`, `packages/ui/src/components`.
No tables, no API module.

## Decisions (autopilot, small and reversible)

- Save current filters uses the same auto name as the `Save as` toggle (no name input designed)
- Picking a set keeps the typed search text (the set never holds search text, B153)
- Unknown tech id in a set: chip reads "Technician", filter still sent (`searchJobs` re-checks
  access)

## Out of scope

- **Up to 10 sets per person** (design note) vs the API cap of 20 (`MAX_SAVED_FILTERS`, B153
  migration and jobs module): question for Edan. Lowering it is a new migration plus
  `apps/api/src/modules/jobs`, which other open PRs touch. The sheet shows what the API lists
- **Rename and delete a saved set** (swipe left): no design of the swipe actions or the rename
  input, and it needs new routes in the jobs module. Question for Edan (design and timing)
- **"$X owed to you"** on the list line: left out, Edan #267 (2026-12-18)
- Status "owes" and Job type in saved sets (design sample rows): not filter groups yet (B153 Out
  of scope)
- Loading, error and empty looks inside the sheet: no design
- Saved sets in insights
