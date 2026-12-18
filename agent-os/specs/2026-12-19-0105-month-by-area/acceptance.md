# Acceptance: Monthly breakdown by city or area (B242)

Sources: product spec F9 ("Breakdowns: by ... city/area"), F2 ("general area (city or ZIP)"), 8.6
("Monthly analytics: owner full, tech own only"); `reference/v0-acceptance.md` "F9, F12" (revenue
by close date in the business time zone, canceled not in revenue, a tech sees only their own
numbers); Edan on #283 (API only until a design). SQL lines test `analytics.month_by_area` in
`supabase/tests/month_by_area.sql`; route lines test `insights.routes.test.ts`.

## By area (F9 city/area, F2 city or ZIP)

- [ ] Given done jobs in November 2026 picked in Austin, Round Rock and Austin, when the owner asks 2026-11, then `byArea` has one line per city with its jobs done and revenue, most revenue first
- [ ] Given a done job whose place has no city and ZIP 78701, when the month is read, then it counts on a line with area "78701"
- [ ] Given a done job whose place has both city Austin and ZIP 78701, when the month is read, then it counts only on the Austin line
- [ ] Given two areas with the same revenue, when the lines are read, then they are in area A to Z order
- [ ] Given done jobs with a typed address (no place) and jobs whose place has neither city nor ZIP, when the month is read, then one line with area null holds them and comes last
- [ ] Given an area with no done job that month, when the month is read, then it has no line; a month with no done jobs answers `byArea` empty
- [ ] Given a done job whose place was changed from Austin to Round Rock by an edit, when the month is read, then it counts under Round Rock
- [ ] Given a customer whose details were erased, when the month is read, then their done jobs count on the null line
- [ ] Given the area lines, when they are added, then revenue equals `getMonthInsights` `current.revenueCents` and jobs equal the month's done jobs

## Same rules as B191 (v0-acceptance F9)

- [ ] Given a done job closed at 23:30 on November 30 in the business time zone (December in UTC), when November is read, then it counts in November
- [ ] Given a canceled job, a deleted job and a done job closed in October, when November is read, then none of them counts in `byArea`
- [ ] Given a done job whose amount the owner corrected, when the month is read, then `byArea` uses the corrected amount
- [ ] Given no month, when the owner asks, then the answer is the business's current month with its `timeZone`

## Privacy (F2 "general area")

- [ ] Given done jobs with a street address and a saved point, when the month is read, then the answer holds only `timeZone`, `month`, `scope` and `byArea` lines of `area`, `jobsDone`, `revenueCents` (no street, point, customer or phone)

## Who sees what (8.6, v0-acceptance "A tech sees only their own numbers")

- [ ] Given the owner, when they ask a month, then `scope` is `business` and every tech's jobs count
- [ ] Given a tech and another tech's jobs in another city, when the first asks a month, then `scope` is `own` and only the caller's jobs count (no line for the other city)
- [ ] Given two businesses, when the owner of one asks, then no job of the other counts
- [ ] Given someone not in the business, when they ask, then the answer is 404 `not_found`
- [ ] Given a businessId that is not a uuid, or a month `2026-13`, when someone asks, then the answer is 400 `validation_failed`
- [ ] Given the database door, when roles are checked, then only `jovi_api` can run `analytics.month_by_area` and no one can run `jobs.done_areas_in`

## Out of scope

- Web or phone cards for areas, and an area highlight: no design (Edan #283)
- Backfilling places for jobs made before B207; filter chip "area" (F10); drill into an area (#183)
- Grouping by ZIP when a city exists, by state or distance; Compare, year view, export
