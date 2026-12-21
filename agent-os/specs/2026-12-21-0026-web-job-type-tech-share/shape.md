# Shape: Web Setup job types "Tech share" column (B300)

Source: backlog row B300; Edan's decision on issue #485 (closed 2026-12-20): "Each job type gets a
default tech percent. Order: the job's own percent, then job type percent, then tech percent, then
business default. Show to techs: stays out for now"; the B298 spec
`2026-12-20-1830-job-type-percent` (the API, Out of scope: "Web Tech share column ... its own web
row after this API merges"); V0 acceptance F4 (whole percents 0-100); product-spec 8.6 (split
percents: owner only, `team.manage`). Design (approved 2026-12-21, Figma section `253:12559`):
`design/web/new-job-type-share-big-exports-and-past-members-web/`
`setup-job-types-and-prices-tech-share.png` (`253:12562`) and `...-tech-share-error.png`
(`253:12797`). Builds on the B285 page (`2026-12-19-1130-web-setup-job-types`). Web only.

## Routes (existing, unchanged; no contract change)

| Route                                              | Method, path                            | Access        | Used for                           |
| -------------------------------------------------- | --------------------------------------- | ------------- | ---------------------------------- |
| `listJobTypePercents`                              | GET `/v1/job-types/percents`            | `team.manage` | each live type's `techPercent`     |
| `setJobTypePercent`                                | PUT `/v1/job-types/{jobTypeId}/percent` | `team.manage` | set a percent, `null` clears it    |
| `getBusinessSplit`                                 | GET `/v1/businesses/{businessId}/split` | `team.manage` | the default named in the info line |
| (B285) `listJobTypes`, `addJobType`, `editJobType` | as before                               | as before     | name and prices                    |

The design note says "PATCH with null"; the contract is PUT (B298). The web follows the contract.

## Behaviour

1. **Column**: a third column "Tech share (optional)" on `/setup/job-types`, one box per row.
   The box shows the saved percent as `40%`; empty shows the placeholder "Tech's own". A
   **Clear** link sits next to a box that holds text; it empties the box (no call yet)
2. **Read**: with `team.manage` in the token for the page's business (display only), the page
   also reads `listJobTypePercents` and `getBusinessSplit`, matched to rows by `jobTypeId`. Page
   loading and error states cover the percents read too (one retry asks both again). A failed
   split read only drops the number from the info line. Without `team.manage`: no column, no info
   line, no percent or split call (the B285 page as now)
3. **Info line** under the table: "Tech share is optional. Empty means each tech's own share, or
   the business default (35%). Clear empties it. A single job can still get its own share."
4. **Typing**: `40` or `40%` (spaces trimmed) is 40; blank is "not set" (`null`). Anything else
   (`37.5`, `140`, `-1`, `abc`) shows "Whole percent, 0 to 100" under the box on Continue, with
   the other B285 lines, all at once, and no call
5. **Continue**: after the B285 edits and new rows, one `setJobTypePercent` per row whose typed
   percent differs from what the API holds, in table order, on the row's current id (the new id
   an edit or add answered). A new row starts at `null` (B298: `addJobType` sets no percent).
   An edit that made a new version keeps the percent (B298 copies it), so it is not sent again.
   A new row with only a percent and no name gets the name missing line
6. **Errors**: a 400 on `techPercent` puts the percent line on that row; any other failure (403,
   404, 503, network) the B285 retry line. The page stays with every typed value; a retry sends
   only what is still unsaved
7. **Where**: plain steps in `job-types-steps.ts` (percent text, check, what to send), state in
   `hooks/use-setup-job-types.ts`, layout in `pages/setup-job-types-page.tsx`. Text via `t()`,
   colors from `tokens.css`, `features/ui` parts

## Decisions (small, reversible, autopilot)

- **Save on Continue**, like the rest of the page (B285): no call per box or per Clear
- **Column and reads only with `team.manage`**: the percents are owner only (8.6). The page
  itself stays on `business.manage` (B285). An owner holds both
- **Generic words kept**: the design's "from the Home services pack" subtitle stays B285's
  "Ready from your trade pack" (B285 decision: no trade name in code)
- **No "Usual length" column**: B285 decided the page picks no length; a row of its own if wanted

## Out of scope

- "Usual length" column, breadcrumbs, pack name in the subtitle
- Show to techs per job type (Edan #485: stays out)
- Phone owner sets the percent per job type (B299)
- Any API, contract or DB change
