# Shape: Excel export gains a summary per tech sheet (B193)

## Scope

Product spec F12: "Excel export (V0) on every filtered list ... Sheets: jobs, summary per tech,
ledger moves". B27 built the `Jobs` sheet and a `Summary` sheet that mixes the business total
line with short per tech lines (done jobs, done amount). B106 asked for a real summary per tech.
This item gives the job list export (`POST /v1/exports/jobs`, used by the phone month screen and
the web Insights download) its own `Per tech` sheet, built from the same rows as the `Jobs`
sheet, so the file still holds exactly the filtered list and its totals match the screen
(v0-acceptance F9, F12).

## No contract change

Same route, body and answer (`exportJobs` in `packages/shared/src/contract/analytics.ts`); only
the file content changes. No migration, no new SQL, no edit in `apps/api/src/modules/jobs` or
the `spreadsheet` integration (the port already takes any number of sheets).

## The file after this item

- `Jobs`: unchanged (B27)
- `Summary`: one line per business: Business, Jobs, Amount (= `totals` of `searchJobs`).
  The per tech lines move out to `Per tech`
- `Per tech` (new): columns Technician, Jobs, Done, Canceled, Amount, Average, then Business
  only when the list spans more than one business (same rule as the `Jobs` sheet):
  - one line per (business, tech id) for every tech holding a job in the list; two techs with
    the same name keep two lines
  - Jobs = every listed job the tech holds (any status); Done and Canceled = those statuses;
    Amount = sum of done amounts; Average = Amount / Done, empty when Done is 0
  - jobs with no tech go on one "Unassigned" line per business, last, so the Jobs column adds
    up to the business `jobs` total and the Amount column to its `amountCents`
  - order: per business, techs by name (then tech id), Unassigned last
- Money: summed in integer cents, Average rounded half up to a whole cent, turned into dollars
  only in the cell (`dollars`, `MONEY_FORMAT`). Never added across businesses (ADR 0010)

## Code

- `apps/api/src/modules/analytics/application/export-jobs.ts`: `summarySheet` keeps the
  business lines; a new `techSheet` (or a small `tech-summary.ts` next to it if it grows past
  ~60 lines) groups `items` by business and tech id. Pure function, unit tested
- Tests: `adapters/http/export.routes.test.ts`. The two B27 lines about per tech lines in
  `Summary` move to the `Per tech` sheet with the same checks (not weakened), and the header
  comment's door notes are updated

## Decisions (autopilot, small and reversible)

- **Per tech lines move from `Summary` to `Per tech`** instead of being kept twice: one place per
  number, and `Summary` stays the business totals that match the screen
- **Columns** come from what the list already holds and F9's words (jobs, revenue, cancel,
  average per job). Tech share, parts and profit per tech need ledger data the list does not
  carry: out of scope (follow-up row)
- **Unassigned line** so the sheet adds up to the screen totals (F12 "totals match the screen")
- **Tech sees own only** needs no new rule: the list (jobs module `searchJobs`) already holds
  only the tech's own jobs, so their `Per tech` sheet has their line only
- **Business column holds the business id**, as the B27 sheets do today; business names in the
  file are a follow-up for all sheets, not this item

## Out of scope (follow-up rows)

- Tech share, parts cost and business profit per tech in the sheet: need a ledger read door.
  Row: "Excel export per tech sheet: tech share, parts and profit from the ledger (F12; from B193)"
- Ledger moves sheet (already a B27 follow-up row)
- Business names instead of ids in the export sheets
- Settlement export (B71) already has its own one tech summary; unchanged
