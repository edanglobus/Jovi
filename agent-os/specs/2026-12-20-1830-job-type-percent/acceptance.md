# Acceptance: Tech percent per job type (B298)

Each line becomes one test with the same words. Tests are written before code. Numbers: business
default 35%, tech percent 30%, job type percent 40%, unless the line says otherwise.

## Order (ledger `pickSplitPercent`)

- [ ] Given job 50%, job type 40%, tech 30% and default 35%, when the percent is picked, then it is 50
- [ ] Given no job percent, job type 40% and tech 30%, when the percent is picked, then it is 40
- [ ] Given no job percent, no job type percent and tech 30%, when the percent is picked, then it is 30
- [ ] Given no job, job type or tech percent, when the percent is picked, then it is the business default
- [ ] Given job type 0% and tech 30%, when the percent is picked, then it is 0 (0 is a percent, only null falls through)

## Set and read the job type percent

- [ ] Given an owner and a live job type, when they set its percent to 40, then the answer is `{ jobTypeId, name, techPercent: 40 }` and `listJobTypePercents` shows 40 for it
- [ ] Given a job type with 40%, when the owner sets null, then the answer and the list show null
- [ ] Given a job type with 40%, when the owner sets 40 again, then the answer is the same and no row or audit row is written
- [ ] Given a job type that jobs use, when the owner sets its percent, then the job type keeps its id and `listJobTypes` shows no new version
- [ ] Given a percent of 37.5, 101, -1, "40" or no `techPercent` field, when the owner sets it, then 400 `validation_failed` and nothing changes (the database answers `invalid_percent` for 101 and -1)
- [ ] Given an archived job type, or one replaced by a newer version, or a missing id, when the owner sets its percent, then 404 `not_found`
- [ ] Given live, archived and replaced job types, when the owner lists percents, then only live ones come, in `listJobTypes` order, null where none is set
- [ ] Given a job type with 40%, when a member reads `listJobTypes`, then no percent is in the answer
- [ ] Given a job type with 40% that jobs use, when the owner renames it, then the new version has 40%
- [ ] Given a new job type added with `addJobType`, when the owner lists percents, then its percent is null
- [ ] Given a job type percent change, when the audit log is read, then it has the old and new `tech_percent`

## Close and previews use the order

- [ ] Given an open job of a type with 40%, tech 30%, no job percent, when it closes done at $200 with $40 parts paid by the business, then the tech gets $64, the business $136 ($96 of the split plus its $40 parts back), and the close saves percent 40
- [ ] Given job percent 50% on a job of a type with 40%, when it closes, then the close uses 50
- [ ] Given a job of a type with no percent, tech 30%, when it closes, then the close uses 30 (today's behavior)
- [ ] Given a job made before its type was renamed, and then 45% set on the new version, when the job closes, then the close uses 45
- [ ] Given a job of an archived type with 40%, when it closes, then the close uses 40
- [ ] Given a job moved by `editJob` from a type with 40% to a type with 25%, when it closes, then the close uses 25
- [ ] Given a type with 33%, when a job closes done at $100.01 with no parts, then the tech gets $33.00 (rounds toward zero) and the business $67.01
- [ ] Given a type with 35% and the tech paid $50 parts on a $40 job, when it closes, then the parts are paid back and the $10 loss is shared at 35% as V0 acceptance F4 says
- [ ] Given a job closed at the type's 40%, when the owner changes the type to 20%, then the closed job, its ledger lines, balance (what a settlement pays) and tech pay still use 40, and an amount correction keeps 40
- [ ] Given an open job of a type with 40%, when the close preview is asked, then it splits at 40
- [ ] Given an open job of a type with 40%, tech 30%, no job percent, when the owner asks `previewJobPercent`, then `followPercent` is 40 and `percent` is 40
- [ ] Given an open job of a type with no percent, tech 30%, when the owner asks `previewJobPercent`, then `followPercent` is 30

## Permissions

- [ ] Given a tech (no `team.manage`), when they set a job type percent or list percents, then 403 `permission_denied`
- [ ] Given an owner of business A, when they set the percent of business B's job type or list B's percents, then 404 `not_found` and B is unchanged
- [ ] Given the database, when `jobs.set_job_type_percent` or `jobs.job_type_percents` is called without `team.manage` live (or for another business), then 42501; only `jovi_api` may execute them, and `jobs.job_type_percent` no one
- [ ] Given a tech or an owner with their own token, when they select `tech_percent` from `jobs.job_types` directly, then 42501 (only the definer functions read it)
- [ ] Given a tech with their own token, when they select the other job type columns directly, then they still read their business's live types (and Bob only his one)
- [ ] Given a tech closing their own job of a type with 40%, when the close runs, then it uses 40 (the definer close reads the percent; the tech needs no `team.manage`)

## Out of scope

- Phone screen to set or see the percent per job type: Design missing (Edan)
- Web "Tech share" column on Setup / Job types & prices (design 154:9180 draws a percent per
  row but no clear or "follows the tech" state): its own web row after this API merges
- "Show to techs" per job type: out, Edan on #485
- Setting the percent inside `addJobType` or `editJobType` (set it after with `setJobTypePercent`)
- Showing the type percent on the job detail or board
- The phone owner job screen's "{percent}% · business default" label (`apps/mobile/src/i18n/en.ts`
  `followPercent`, `features/owner-job/tech-share.ts`): the followed percent may now be a job type
  or tech percent, so the label can name the wrong source. Follow-up row
