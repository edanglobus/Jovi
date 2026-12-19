# Acceptance: Avg. ticket on the web monthly archive (B210)

Each line becomes one test with the same words. Tests are written before code.
Sources: product spec F9 ("average per job"), F12 ("Monthly archive"), 8.6;
`reference/v0-acceptance.md` "F9, F12" (the API decides every number, close date in the business
time zone) and "Security and permissions". Design: `design/web/reports-and-payroll` Monthly
archive (Avg. ticket column). Average rule: B26 `averageCents` (half up, null with no job done).

## Database (`supabase/tests/history_months.sql`)

- [ ] Given done jobs of $50.00 and $300.25 closed in 2026-10 and a canceled job, when the owner reads the months, then 2026-10 has `average_cents` 17513 (35025 / 2, half up)
- [ ] Given a month with no job done, when the months are read, then its `average_cents` is null
- [ ] Given a month, when the months are read, then its `average_cents` equals `analytics.month_numbers` `average_cents` for that month and the same caller
- [ ] Given a tech without `analytics.view_all`, when they read the months, then `average_cents` is their own revenue / their own jobs done

## API (`archive.routes.test.ts`)

- [ ] Given the database answers `average_cents` 17513 for 2026-10, when the owner lists months, then 2026-10 has `averageCents` 17513
- [ ] Given the database answers `average_cents` null for a month, when the months are listed, then its `averageCents` is null
- [ ] Given months in 2025 and 2026, when listed, then the `years` lines have no average (unchanged)

## Web (`archive.ts`, `pages/archive-page.tsx`)

- [ ] Given November 2026 with `averageCents` 12972, when its row shows, then Avg. ticket reads "$130"
- [ ] Given a month with `averageCents` null, when its row shows, then Avg. ticket reads "—"
- [ ] Given the table, when it shows, then the columns read Month, Revenue, Profit, Jobs, Settlement, Avg. ticket, vs prev. in that order
- [ ] Given a very large average, when its row shows, then the value stays on one line cut with "…"

## Permissions (8.6; the API decides)

- [ ] Given a user of business A, when they list months with businessId of business B, then 404 not_found and no average of B is answered (existing test, still green)
- [ ] Given a tech, when they list months, then scope is own and `averageCents` counts only their jobs

## Out of scope

- Average on the year lines or chips, an average on the phone History, an average change in
  vs prev., Export to Excel and the entry point to History. See `shape.md`
