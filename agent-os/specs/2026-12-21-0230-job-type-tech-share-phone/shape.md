# Shape: Phone owner sets tech share per job type (B299)

Source: backlog row B299 (Out of scope of the B298 spec `2026-12-20-1830-job-type-percent`:
"Phone screen to set or see the percent per job type"); Edan's decision on issue #485 (order:
job, then job type, then tech, then business default; no Show to techs); V0 acceptance F4 (whole
percents 0-100); product-spec 8.6 (split percents: owner only, `team.manage`). Design (approved
2026-12-21, Figma section `251:8831`): `design/mobile/new-close-photo-big-exports-invite-and-job-edits/`
`business-settings-job-types-default.png` (`252:9257`) and
`business-settings-job-types-tech-share-sheet.png` (`252:9341`). Rules reused from the web
version, spec `2026-12-21-0026-web-job-type-tech-share` (B300). Phone only; phone screens are
not shared with the web.

## Routes (existing, unchanged; no contract, API or DB change)

| Route                 | Method, path                            | Access        | Used for                                   |
| --------------------- | --------------------------------------- | ------------- | ------------------------------------------ |
| `listJobTypePercents` | GET `/v1/job-types/percents`            | `team.manage` | the rows (live types, in pack order)       |
| `listJobTypes`        | GET `/v1/job-types`                     | `signed_in`   | each row's price range, by `id`            |
| `setJobTypePercent`   | PUT `/v1/job-types/{jobTypeId}/percent` | `team.manage` | Save share; `null` = each tech's own       |
| `listMembers`         | GET `/v1/members`                       | `team.manage` | the "Each tech's own share" line           |
| `getBusinessSplit`    | GET `/v1/businesses/{businessId}/split` | `team.manage` | where Custom starts when no percent is set |

## Behaviour

1. **Entry**: a "Job types" row on the Me tab, in its own card under the Me links, only when the
   token gives `team.manage` for a business (display only). It opens `/job-types/{businessId}`
   for the first such business (ids sorted, as the board and balances pick)
2. **Job types screen** (`252:9257`): large title "Job types", one card of rows in the API's
   order. Row: the name; under it `$150–$250 · tech's own share` or `$180–$1,100 · tech share
40%`; a chevron. A type with no price range shows only the share part. Loading, error with
   retry, offline and empty ("No job types yet") state cards
3. **Tech share sheet** (`252:9341`): a tap on a row opens the sheet over the list. Title "Tech
   share for this job type", body "New jobs of this type use it, unless a job has its own. Closed
   jobs keep their split." Two choices: **Each tech's own share** (detail: active members who
   take jobs, in `listMembers` order, `Dani 35% · Mike 35% · Carlos 40%` from `percentInUse`;
   more than 3: the first 3 then `+2 more`; none: "No techs yet"; the members read failed: no
   detail) and **Custom for this job type** (hint "Whole percents, 0 to 100", − and + stepper,
   one percent a step, 0 to 100). It opens on the saved value; Custom starts at the saved
   percent, else the business default (`getBusinessSplit`), else `DEFAULT_TECH_PERCENT`. **Save
   share** is on only when the pick differs from the saved value
4. **Save**: one `setJobTypePercent` with the business id and the percent (`null` for each
   tech's own). Saved: both list reads load again, the sheet closes, the row shows the new
   share. 404 (the type was archived or renamed meanwhile): the list loads again, the sheet
   closes, the screen shows "This job type changed. Pick it again." 503 or network: "You're
   offline. Your pick is kept: try again." Any other failure: "The share wasn't saved. Try
   again." Both keep the sheet open with the pick
5. **Where**: words and rules in plain `.ts` (`job-types.ts`: rows, sheet text, pick, step,
   save outcome), reads and save in `hooks/use-job-types.ts`, layout in
   `screens/JobTypesScreen.tsx` and `components/JobTypeShareSheet.tsx`. Text via `t()`, values
   from `@jovi/ui` tokens. The route file `src/app/job-types/[businessId].tsx` renders the screen

## Reuse

- The two-choice card with the stepper (Business default / Custom, − percent +) is drawn the
  same in Owner job's sheet (B187). It moves down to `@jovi/ui` as `ShareChoices` (presentational:
  labels, picked, percent, onPick, onStep), and Owner job's `TechShareSheet` uses it, with no
  change to what it shows or does. The pick and step rules (a few lines each) stay in each
  feature's plain `.ts`: the job sheet and the job type sheet pick different things
- Price range text: `formatMoney` from `@jovi/shared` with `trimZeroCents`, as New job does
- `personName` for a member with a null name

## Decisions (small, reversible, autopilot)

- **Feature folder** `apps/mobile/src/features/business-settings`: the design names the area
  "Business settings"; later settings (B195 weekday) can live there
- **Entry on Me, one row**: the design draws the screen under the Me tab but not the Me row;
  a plain "Job types" row like the "Login & security" row. One business (the pilot); a person
  managing several gets the first, sorted by id
- **Sheet over the list, no job type detail page**: the design draws the sheet over a detail
  header ("usually 2 h", "Used on 214 jobs"). The count needs an API that does not exist, and
  the page is not drawn on its own. The sheet opens over the list; the detail page waits
- **Custom start**: the saved percent, else the business default, so the first + or − starts
  from what most techs get
- **Save per type, not per screen**: the phone sheet saves at once (unlike the web page's
  Continue), as Owner job's sheet does

## Out of scope

- Job type detail page, "usually N h" and "Used on N jobs" (needs a job count API)
- Adding, renaming, archiving job types or their prices on the phone
- Show to techs per job type (Edan #485: stays out)
- Business settings for other values (B195 weekday is blocked on design)
- Any API, contract or DB change
