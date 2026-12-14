# Acceptance: Money > This month opens Monthly insights (B139)

Source: reference `design.md` "Information architecture" ("Insights = Money > This month"),
product spec F9 (owner "This month", tech sees only own numbers) and 8.6 matrix (monthly analytics:
owner full, tech own only), approved designs `design/mobile/owner-companion-monthly-insights/` and
`design/mobile/owner-companion-balances/` (approved 2026-12-13). The app has no component test
runner, so lines test the link's logic in `features/insights/*.test.ts`.

## Link on the Money tab

- [ ] Given an owner in a business, when the Money tab shows, then a "This month" link shows
- [ ] Given a tech in a business, when the Money tab shows, then the "This month" link shows too (the screen shows only their own numbers, B26)
- [ ] Given a person in no business, when the Money tab shows, then no "This month" link shows
- [ ] Given the link, when it is tapped, then the app opens the Monthly insights route `/insights`
- [ ] Given a person in two businesses, when the link decides to show, then it uses the same business as the This month screen (first by id)

## Permissions

- Owner vs tech: both see the link; what the screen shows is decided by the API (B26 lines, unchanged)
- Business A vs B: the link carries no business id; the screen picks the business and the API checks membership (B26)

## Out of scope

- A designed Money sub-navigation (Balances | This month): no approved design yet
- Tech "My month" screen (design `earnings/`), changes to This month, API or tables
