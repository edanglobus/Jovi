# Shape: This month keeps the URL month when the first business id arrives (B216)

## Scope

B212 (spec `2026-12-15-1600-insights-business-reset`) resets web This month when the business in
view changes: a `month` in the URL counts as none and the page replaces the URL with `/insights`.
Its behavior 3 says **opening is not a change**: the first render keeps the URL's month (a History
link, a reload, a shared URL). The #291 AI review found a gap: `shownBusiness` starts at the first
`businessId`, so if the first render has no id yet (`useBusinesses` answers `{}` until the session
store is `signed_in`) and the id arrives a render later, none to an id counts as a change and
drops the URL month. The same happens if the id briefly goes to none and back (a session refresh
that gives `{}` for a moment).
This closes the gap. **No API, contract or DB change.** Web only,
`apps/web/src/features/insights/hooks/use-insights.ts` and its page test.

## Behavior

1. **The first id is not a change**: none to an id keeps the URL's month; the id's business is
   asked with that month and the title reads that month
2. **A change compares ids, not none**: the hook remembers the last business id that was not
   none. A change is a new id that differs from it. Going to none is not a change by itself
3. **A, none, A** keeps the URL month (same business again, B212 behavior 3)
4. **A, none, B** is a change: B212 behaviors 1 and 2 apply (URL to `/insights`, replace, B never
   asked with A's month, menu shut)
5. Everything B212 already covers stays as is (its tests stay green)

## Decisions (autopilot, small and reversible)

- **Remember the last id that was not none** in the existing `shownBusiness` state in
  `use-insights.ts` (render-time compare), instead of a new effect or ref, so the first id and a
  brief none both pass without a reset and no ask goes out with a dropped month
- While the id is none, nothing is asked (`enabled: businessId !== null`, unchanged)

## Out of scope

- The #291 nit (`setDropMonth(false)` in `onPick` has no own test): B212's "picks October after
  the reset" test covers the pick after a reset; a pick during the one render before the URL
  change lands is not reachable from the UI. No change
- Compare periods and History (B215 works on History in parallel) keep their URL search, as in
  B212
- A business picker on web
