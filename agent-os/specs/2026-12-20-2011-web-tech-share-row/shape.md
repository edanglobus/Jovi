# Shape: Tech share row with Change in the web open job drawer (B296)

## Scope

Edan on issue #444 (2026-12-20): "Web open job drawer gets a Tech share row with Change like
phone S.5; no source label; no percent at create." Approved design
`web/new-job-edit-money-fixes-erase-and-setup-web`:

- **Tech share row** (`jobs-job-drawer-tech-share-row`, Figma `222:12213`): a **Money** card in
  the job drawer of an open job, "Set when the job is closed", rows **Price** and **Tech share**
  (`35%` and a **Change** link). No source label after the percent
- **Tech share change** (`jobs-job-drawer-tech-share-change`, Figma `223:11916`, "Same rules as
  the member drawer"): Change adds a card "Tech share for this job", "Changes this job only.
  Closed jobs keep the split they closed with.", two choices **Business default** (`35%`) and
  **Custom for this job** ("Whole percents, 0 to 100", − `40%` +). The footer becomes **Cancel**
  and **Save share**

Web only. Existing routes, unchanged:

| Route               | Method, path                           | Access         | Used for                                 |
| ------------------- | -------------------------------------- | -------------- | ---------------------------------------- |
| `getJobDetail`      | GET `/v1/jobs/{jobId}`                 | `job.view_all` | Price (`quotedPriceCents`), status       |
| `previewJobPercent` | GET `/v1/jobs/{jobId}/percent-preview` | `team.manage`  | `jobPercent`, `followPercent`, `percent` |
| `setJobPercent`     | PUT `/v1/jobs/{jobId}/percent`         | `team.manage`  | Save share (`null` = Business default)   |

Traces: Edan #444; product-spec F4 (default 35%, "overridable per tech or per job") and 8.6
(split percents: owner only, `team.manage`); V0 acceptance F4 (job percent beats job type, tech
and default (B298, Edan #485), whole percents 0-100); B65 (open jobs only, `null` clears, 409 on
a closed job); B187 (preview and sheet rules); B245 (member drawer choice rules).

## Behaviour (parity with phone S.5 and the member drawer)

- Shown for an open job (`new`, `offered`, `accepted`, `on_the_way`, `arrived`) when the page's
  business gives `team.manage` (display only; the API decides). A done job keeps its B240/B260
  Money card; a canceled job has none
- One `previewJobPercent` read (no `jobPercent`) per open drawer, key under `["jobs", ...]` so
  every `["jobs"]` reload asks it again. No per-pick preview: the web design has no split lines
- Row: `{percent}%` (the preview's `percent`: saved job percent, else what it follows). While
  the read loads the row has no number and no Change; failed: a short line and Try again
- Price row: the detail's `quotedPriceCents` in whole dollars (`$180`); no quoted price, no row
  (as phone S.4)
- Change: the saved value is picked (no job percent: Business default; else Custom at it).
  Business default reads `{followPercent}%`. Picking Custom from the default starts at
  `followPercent` (member drawer: starts at what the tech gets now). The stepper moves by one,
  0 to 100 (`stepPercent`, `PercentStepper` from `features/ui`); it works only while Custom is
  picked
- Save share is on only when the pick differs from the saved `jobPercent`. It sends
  `setJobPercent` `{ businessId, jobPercent }` (`null` for Business default). No
  `Idempotency-Key`: a PUT sent again answers the same (B65)
- Saved: the change card closes, every `["jobs"]` query reads again, the row shows the new percent
- 409 `illegal_status_change` (closed meanwhile): the change card closes, says the job is closed
  and keeps its split, `["jobs"]` reads again (the drawer then shows the done or canceled job).
  404 `not_found`: "This job is no longer available", reads again. No connection
  (`service_unavailable`) or another failure: the pick stays, a short reason, Save share again
- Cancel, X, another row or a closed drawer drop the pick (nothing kept)

## Decisions (derived, small and reversible)

- **No source label**, in the row or the choice (Edan #444). The first choice keeps the design's
  words "Business default" although since B298 the followed percent may be the job type's or the
  tech's: same as the phone after B301 (PR #519 Out of scope: "the API does not say which source")
- **Price shows the quoted price**, not the design's "$180 to $420" range: the job detail has no
  job type id or range. See Out of scope
- **Footer while changing**: Cancel + Save share replace the drawer's actions (Cancel job, Choose
  a tech), as the design. Outside Change the footer is as today
- **Share choice in `features/ui`**: `ShareChoice` and `percentBody` are added to
  `features/ui` (`share-choice.ts`) for the job drawer. Team is not touched in this item (open
  PR #516 changes it), so team keeps its own copy for now; a later chore points team at the
  `features/ui` one and drops the copy

## Touches

`apps/web/src/features/jobs` (new `share.ts`, `hooks/use-job-share.ts`,
`components/ShareCards.tsx`, `JobDrawer.tsx`, `hooks/use-jobs.ts`, `api.ts`),
`apps/web/src/features/ui` (`share-choice.ts`, door), `apps/web/src/i18n`. Not
`apps/web/src/features/team` (PR #516). No API, contract, migration or table change. Tables read
through the API: `jobs.jobs`, `jobs.job_types` (B298 percent, via the preview), `jobs.job_parts`.

## Out of scope

See `acceptance.md`.
