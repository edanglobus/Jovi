# Shape: Monthly breakdown by city or area (B242)

## Scope

Backlog row B242: "Monthly breakdown by city or area from structured addresses (B62, B207), API
only; web cards for the new breakdowns wait for a design (Edan #283; B192 out of scope)".
Sources: product spec F9 ("Breakdowns: by tech, job type, city/area, ..."), F2 ("general area
(city or ZIP)"), 8.6 ("Monthly analytics: owner full, tech own only"); v0-acceptance "F9, F12"
(revenue by close date in the business time zone, canceled not in revenue, a tech sees only their
own numbers); Edan on #283 (2026-12-18): "City/area waits for structured addresses (B62), and the
new breakdown cards stay API-only until a design is in Figma".

B62 saves a job's picked place in `jobs.job_places` (city, ZIP, point); B207 makes New job and
Edit job send it. B192 left area out because jobs had no city. Now the API answers one more
breakdown. **API only**: no web or phone card (no design, #283).

## Route (contract: `packages/shared/src/contract/analytics.ts`, written in the spec commit)

`GET /v1/insights/areas`, id `getMonthByArea`, access `signed_in`, tag `analytics`.

- Query: `businessId` (uuid), `month` (`yyyy-mm`, optional: the business's current month)
- Answer 200: `{ timeZone, month, scope ("business" | "own"), byArea: { area (string | null),
  jobsDone (>= 1), revenueCents }[] }`
- Errors: 400 `validation_failed` (businessId or month wrong), 404 `not_found` (caller not in the
  business). Same as `getMonthBreakdowns`

Defined and exported in the spec commit, **not** in `analyticsRoutes` yet (the drift test
refuses a contract route the app does not serve). `test-writer` adds it to `analyticsRoutes`,
runs `pnpm contract`, `pnpm format`, stages `apps/api/openapi.yaml` with the red tests.

## Numbers (same rules as B191 and B192, so the list adds up to the tiles)

- A job counts when it is **done** and `closed_at` is in the month in the business time zone;
  deleted and canceled jobs count nowhere. Revenue is `amount_cents` (the corrected amount)
- **Area** = the job's saved place city, else its ZIP (the same words as the offer's `area`, B62).
  Read live: an edit that clears or changes the place moves the job; an erased customer's places
  are deleted (B62), so their jobs fall in the null line
- One line per area text, exactly as saved (Places names it the same way each time). Order: most
  revenue first, then area A to Z (byte order, `collate "C"`), the null line last; no 0-job line
- `byArea` revenue adds up to `getMonthInsights` `current.revenueCents`, and `jobsDone` to the
  month's done jobs
- One business per call (ADR 0010)

## Database (new migration `20261219093000_month_by_area.sql`, read-only functions)

- `jobs.done_areas_in(business, from_at, to_at)`: the jobs door, live done jobs closed in
  [from, to) with `tech_id`, `amount_cents` and `area` (left join `jobs.job_places`). Granted to
  no one. Same filter as `jobs.done_in`: keep them in step
- `analytics.month_by_area(business, month) returns jsonb`: the door, definer,
  `search_path = ''`. Same checks and scope as `analytics.month_breakdowns` (signed in, member,
  month format, `analytics.view_all` else own). Granted to `jovi_api` only; add it to
  `supabase/tests/business_isolation.sql`
- No table change, no change to `jobs.done_in` or `analytics.breakdowns_of`

## API (`apps/api/src/modules/analytics`)

- `application/get-month-by-area.ts` + `MonthByAreaRepo` port in `ports.ts`
- `adapters/db/areas.repo.ts`: `select analytics.month_by_area($1, $2)` as the caller, parsed by
  the contract schema (reuse `camelKeys` from `breakdowns.repo.ts`: move it to one helper in the
  module, don't copy it)
- `adapters/http/insights.routes.ts`: serve `getMonthByArea`; same error mapping as breakdowns

## Privacy

The answer carries only the area text (city or ZIP), counts and cents. Never the street, unit,
point, customer name or phone; logs carry none of them. A tech gets only their own jobs (they
already saw those addresses).

## Decisions (autopilot, small and reversible)

- **Own route, not a field on `getMonthBreakdowns`**: a required field there breaks every web
  fake of `MonthBreakdowns` (learnings 2026-12-18, #400), and open PR #412 is changing those web
  files. A separate read keeps B242 API only and out of `apps/web`. A later card can call both
- **City, else ZIP**: the offer's area words (F2, B62); a job with both counts under its city only
- **Exact text grouping**, no case folding or state: Places answers one spelling per city. Two
  same-named cities in different states would merge (pilot is one local business)
- **No highlight**: F9's 2-3 insight cards are full (B192 order); an area highlight needs a design

## Out of scope

- Web or phone cards for areas (Design missing, Edan #283); an area highlight
- Backfilling places for jobs typed before B207 (paid Places lookups); they stay in the null line
- Filter chip "area" on the jobs list (F10), click to drill into an area's jobs (#183)
- Grouping by ZIP when a city exists, by state, by distance, maps; Compare and year views; export
