# Shape: Money > This month opens Monthly insights (B139)

## Scope

Follow-up of B26 (`agent-os/specs/2026-12-14-2035-monthly-insights`): the This month screen
(`app/insights.tsx`) exists but nothing in the app opens it. Reference `design.md`: "Insights =
Money > This month". This item adds that entry on the Money tab. No API, no tables.

Touches: `apps/mobile/src/features/insights` (the link and its rule), `apps/mobile/src/app/(tabs)/money.tsx`
(places the link above the balance), `apps/mobile/src/i18n/en.ts` (one key). `features/money` is
left as is.

## Routes

None. The screen reads the existing `GET /v1/insights/month` (B26).

## Decisions (autopilot, small and reversible)

- **No drawn entry**: the approved designs show This month (`owner-companion-monthly-insights`)
  and Balances (`owner-companion-balances`) but no control that links them. So the entry is the
  smallest one from existing parts: a `@jovi/ui` `Button`, variant `tinted` (second action),
  label "This month", at the top of the Money tab above the balance. Edan can restyle it later
  (one component, text through `t()`)
- **The link belongs to the insights feature**: `InsightsLink` is exported from the insights
  door, so the rule "who may open it" sits next to the screen it opens (same as `NewJobButton`)
- **Who sees it**: everyone in at least one business, owner and tech. The screen already shows
  each person their scope (owner: business, tech: own, B26). Someone in no business sees no
  link, since the screen would have nothing to show. The rule is `insightsBusiness` (B26), so the
  link and the screen agree on the business
- **Tech "My month"** (design `earnings/`, goal ring, best days, by business) is a different
  screen and a later row. Until it exists the tech's link opens the same This month screen in
  scope own
- **Back** returns to the Money tab (the screen's header already calls `router.back()`)

## Out of scope

- A styled card or segmented control for Money (Balances | This month): no approved design
- Tech "My month" screen (design `earnings/`), owner Balances by tech (B89)
- Any change to the This month screen itself, the API or the database
