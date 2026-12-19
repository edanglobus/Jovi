# Shape: change a closed job's tech share (B260)

## Scope

The approved design `jobs-job-drawer-correct-amount` (Figma `212:10152`, README: "Tech share can
be changed here too") has a "Change" link on the Money card's Tech share row. B240 left it out:
no route changes the percent of a done job (`setJobPercent` is for open jobs only). B260 makes
the change a **correction**, the same as an amount fix: the job is split again with the new
percent (and the new amount, if typed), its saved shares change, and the ledger gets one new
correction line for the difference. Old lines stay (F5 append-only). One drawer, one reason,
one Save correction.

Sources: `reference/product-spec.md` F4 (percent "overridable per tech or per job"; whole
percents 0-100), 8.6 ("Edit amount after close": owner yes, tech no), `reference/v0-acceptance.md`
F4 ("Job percent beats tech percent", "37.5% is rejected", "An owner change creates a new
correction move and an audit log row"), F5 (ledger append-only), B70 (a settled job's fix is a new
correction move in the open week), B110 (other closed jobs keep their split).

## Routes (contract in `packages/shared/src/contract/jobs.ts`)

Written now: `correctionTechPercentSchema` (whole 0-100, exported). The red step wires it into
the two routes below and runs `pnpm contract` (a served route changed before its tests would
break the drift test). No new route.

| id                     | method, path                              | change                                           |
| ---------------------- | ----------------------------------------- | ------------------------------------------------ |
| `correctJobAmount`     | POST `/v1/jobs/{jobId}/correct-amount`    | body `techPercent?: correctionTechPercentSchema` |
| `previewJobCorrection` | GET `/v1/jobs/{jobId}/correction-preview` | query `techPercent?` (coerced, same rule)        |

- `correctJobAmount`: `techPercent` left out keeps the percent the job closed with (today's
  behavior). `amountCents` stays required: to change only the share, send the saved amount.
  Not whole, below 0 or above 100: 400 `validation_failed` (add to its errors' `when`).
  Access unchanged: `job.change_amount_after_close`. `techPercent` is part of the request, so
  the same `Idempotency-Key` with another percent is 409 `idempotency_key_reused`
- The answer's `close.techPercent` is the new percent
- `previewJobCorrection`: `after` is non-null when `amountCents` or `techPercent` is given; it is
  split with `techPercent ?? saved` and `amountCents ?? saved`. Top-level `techPercent` stays the
  saved one. Bad `techPercent`: 400

## Database (migration `20261219120000_job_tech_share_change.sql`)

- `jobs.correct_amount(business, job, money jsonb)`: same signature (the lock names it), reads
  `money ->> 'tech_percent'` (null keeps the saved percent), saves it in `jobs.jobs.tech_percent`
  with the new shares. The column check (0-100) stays the last net
- `jobs.lock_closed_money()`: `tech_percent` moves from "never changes after close" to the group
  that only `jobs.correct_amount` may change (with `jobs.correcting` on). Everything else as
  before
- `jobs.job_percent` is not touched (it is the open job's choice, B65); `tech_percent` is "the
  percent this close used", which later corrections read
- Audit: `jobs.jobs.tech_percent` is already audited (not personal), so the change gets its
  audit row from the existing trigger. No table change, no new grant

## API (`apps/api/src/modules/jobs`)

- `CorrectAmountInput.techPercent?`, `PreviewCorrectionInput.techPercent?`. `decide` splits with
  `input.techPercent ?? view.techPercent`; `CorrectMoney.techPercent` is sent to the repo in the
  `money` json. One `decide` for preview and save, so they never disagree
- Parts-above-amount confirm (B78) unchanged: it depends on the amount only
- The fix-request answer (B69, `modules/ledger` `fix-requests.ts`) sends no percent: unchanged

## Web (`apps/web/src/features/jobs`, `apps/web/src/features/ui`)

- Money card Tech share row: "<percent>%" and a "Change" link (owner with
  `job.change_amount_after_close`, done job). Change opens, in place, the whole-percent stepper
  of the member drawer (− and +, "Whole percents, 0 to 100", design `team-member-drawer-turned-on`)
- The stepper and `stepPercent` move down from `features/team` to `features/ui` (shared code
  moves down, never sideways); the member drawer uses the moved one
- The preview reads again (debounced like the amount) with `techPercent`; the "before → after"
  lines show the new split. With only the percent changed, the amount box may stay empty
- Save correction is on with a reason and (a valid amount that differs, or a percent that
  differs). It sends `amountCents` (typed, or the saved one) and `techPercent` only when changed.
  One `Idempotency-Key` per amount, percent and reason. After a save the percent closes
- Logic in `correction.ts` (pure, tested), state in `hooks/use-correction.ts`, words via `t()`

## Decisions (autopilot, small and reversible)

- **A correction, not a new route**: the design has one footer (Save correction) and one reason
  for both changes; one save writes one correction line. Same permission and the same rules
  (append-only, settled job fixed in the open week)
- **Permission** `job.change_amount_after_close`, as the amount fix: the change moves money of a
  closed job. `team.manage` stays for open jobs and techs' percents
- **Amount stays required** in `correctJobAmount`: no change to its other callers

## Touches

`packages/shared/src/contract` (jobs), `apps/api/src/modules/jobs` (correct amount, preview),
`apps/web/src/features/jobs` (correction cards), `apps/web/src/features/ui` (percent stepper),
`apps/web/src/features/team` (uses the moved stepper), `apps/web/src/i18n`,
`supabase/migrations` (20261219120000), `supabase/tests`. Tables: `jobs.jobs` (`tech_percent`
now changes by a correction), `ledger.entries` (new correction lines, no schema change).
