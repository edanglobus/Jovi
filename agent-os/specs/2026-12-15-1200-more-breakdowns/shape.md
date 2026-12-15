# Shape: More monthly breakdowns (B192)

## Scope

Backlog row B192: "Monthly breakdowns on web by city or area, payment method, lead source and day
or hour (F9; from B106)". Product spec F9: "Breakdowns: by tech, job type, city/area, payment
method, lead source, day and hour" and "2-3 rule-based insight cards (no AI in V0)"; 8.6
("Monthly analytics: owner full, tech own only"); v0-acceptance "F9, F12" (revenue by close date
in the business time zone, canceled not in revenue, a tech sees only their own numbers).

Builds on B191 (`2026-12-15-1125-month-breakdowns`, merged in #268): the same route
`getMonthBreakdowns` answers four more breakdowns and one more highlight. Only what the approved
designs show goes on the web: the design's **"Cash was 61% of payments"** highlight
(`design/web/reports-and-payroll` This month, Figma `72:2594`, approved 2026-12-13). No approved
design shows a payment method, lead source, weekday or hour card, so those are API only until a
design exists (Out of scope). One new migration (read-only functions), no table change.

## Route change (contract: `packages/shared/src/contract/analytics.ts`)

`GET /v1/insights/breakdowns` (`getMonthBreakdowns`), same input, access and errors as B191. The
answer gains (each over the month's done jobs that the scope counts, like `byTech`):

- `byPaymentMethod`: `{ method (paymentMethods | null), jobsDone, revenueCents,
  collectedByTechsCents }[]`, most revenue first, then `paymentMethods` order, the null line last;
  no row for 0 jobs. `collectedByTechsCents` is the part paid to the tech (`paid_to = 'tech'`)
- `byLeadSource`: `{ leadSource (leadSources | null), jobsDone, revenueCents }[]`, same order
  rules (`leadSources` order, null "not set" line last)
- `byWeekday`: always 7 items `{ weekday 0..6 (0 = Sunday), jobsDone, revenueCents }`, 0 when none
- `byHour`: always 24 items `{ hour 0..23, jobsDone, revenueCents }`, 0 when none
- `highlightKinds` becomes `top_job_type`, `top_payment_method`, `top_tech`, `best_month`;
  new `highlightSchema` member `top_payment_method`: `{ method, revenueCents,
  collectedByTechsCents, jobsDone, shareBasisPoints }`
- Shared constants `WEEKDAYS = 7`, `DAY_HOURS = 24`, exported from `@jovi/shared`
- Summary: "... revenue by tech, payment method, lead source, weekday and hour, and highlights ..."

**Contract goes in with the red tests, not in the spec commit**: the route is already served,
and the API checks its answer against the contract, so adding required fields turns 7 B191 route
tests red and typecheck fails in `breakdowns.ts` and the web fixtures. The hooks refuse a red
commit and push (learnings 2026-12-15). `test-writer` applies the contract above, runs
`pnpm contract`, stages `apps/api/openapi.yaml`, and adds the new fields to the existing B191
fixtures and exact-shape assertions in the same red commit.

## Numbers (same rules as B191, so every list adds up to the tiles)

- A job counts when it is **done** and `closed_at` is in the month in the business time zone;
  deleted and canceled jobs count nowhere. Revenue is `amount_cents` (the corrected amount)
- `byPaymentMethod`, `byLeadSource`, `byWeekday` and `byHour` revenues each add up to
  `getMonthInsights` `current.revenueCents`, and their `jobsDone` to the month's done jobs
- **Job time** for weekday and hour: `scheduled_at`, else `created_at` (null `scheduled_at` means
  "now", B10), in the business time zone. It is when the customer needed the work, which is what
  "busy days and hours" answers for dispatch; the job still counts in the month it closed
- One business per call: money is never added across businesses (ADR 0010)
- Read live through `jobs.done_in`; it needs `payment_method`, `paid_to`, `lead_source` and the job
  time, so a new migration drops and creates it with those columns (return type change) and
  replaces `analytics.breakdowns_of`. Never edit B191's migration

## Highlight `top_payment_method` (rule-based, F9 "2-3 insight cards")

The payment method with the most revenue (ties: `paymentMethods` order; never the null line),
with `revenueCents`, `collectedByTechsCents`, `jobsDone` and `shareBasisPoints` of the month's
revenue (half up). Only when revenue is above 0 and 2 or more methods have revenue. Empty in scope
own. Order `top_job_type`, `top_payment_method`, `top_tech`, `best_month`, at most 3
(`MAX_HIGHLIGHTS`): the design row shows job type first and payment method in it.

Web card (design): title "Cash was 61% of payments" (method word from `jobs.payment.*`, whole
percent half up), subtitle "$11,240 collected by techs" from `collectedByTechsCents`; when that is
0, the B191 subtitle "$11,240 from 54 jobs" from `revenueCents` and `jobsDone`. Sparkle icon,
one line each cut with "…", no chevron (as B191).

## Decisions (autopilot, small and reversible)

- **Same route, more fields**, not a new route: one ask per month for the page, the phone can
  reuse it, B191 left "B192 can reuse it" for this
- **API ships every breakdown F9 names except area**, the web shows only the designed highlight;
  cards wait for a design (never invent a screen)
- **Payment highlight second**, so a month where all four rules apply shows the design's job type
  and payment cards; `best_month` drops first. B191's order tests stay true (no payment highlight
  when one method)
- **Job time = scheduled, else created**, see Numbers. **Weekday 0 = Sunday** (US pilot, Postgres
  `extract(dow)`); 24 hourly items so a later card can band them (the design's "6–9 PM")
- **Null lines**: payment method is always set on a done job today, lead source is optional;
  one null line keeps each list adding up to revenue

## Out of scope

- **City or area breakdown**: jobs have one free-text `address`, no city or ZIP field. Needs
  structured job addresses (B62 "Offer area: city or ZIP ... from structured addresses") first,
  and a design. needs-edan: confirm area waits for B62
- **Web cards for payment method, lead source, weekday and hour**: no approved design (Design
  missing, Edan). The API answers them already
- The design's "9 offers waited over 5 minutes" highlight (response times, B191 Out of scope)
- Click a highlight or bar to open the filtered jobs (#183), phone breakdowns, Compare, year view,
  `monthly_stats` (B177), Excel export of the breakdowns
