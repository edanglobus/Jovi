# Acceptance: change a closed job's tech share (B260)

Sources: approved design `jobs-job-drawer-correct-amount` ("Tech share can be changed here too",
"Change" link), `reference/product-spec.md` F4 (percent overridable per job, whole 0-100), 8.6
(edit after close: owner yes, tech no), `reference/v0-acceptance.md` F4 ("Job percent beats tech
percent", "37.5% is rejected", "An owner change creates a new correction move and an audit log
row"), F5 (ledger append-only; "Close week" locks a settlement), B70, B110. Database lines become
pgTAP in `supabase/tests/job_tech_share_change.sql`; API lines vitest in
`apps/api/src/modules/jobs`; web lines vitest in `apps/web/src/features/jobs` and `features/ui`.

## Database

- [ ] Given a done job split at 35%, when `jobs.correct_amount` runs with `tech_percent` 40 and the matching shares, then the job keeps 40 in `tech_percent`, the new shares, and one correction entry for the difference; the job's first entry is unchanged
- [ ] Given `money` with no `tech_percent`, when the correction runs, then the job keeps the percent it closed with (as before)
- [ ] Given `tech_percent` 101 or -1, when the correction runs, then it is refused and the job and the ledger do not change
- [ ] Given a done job, when anyone updates `tech_percent` outside `jobs.correct_amount`, then the lock refuses it (as for the amount and the shares)
- [ ] Given a percent change, when the audit log is read, then it has a row for `jobs.jobs` `tech_percent` with the old and new value
- [ ] Given a job in a closed settlement, when its percent is corrected, then the new correction entry is in the open week and the settled entries do not change
- [ ] Given a tech of the same business, when they call `jobs.correct_amount` with a percent, then the database refuses (42501)

## API

- [ ] Given the owner and a done job of $200, parts $40 paid by the tech, at 35% (tech $96), when they send `correctJobAmount` with the same amount, `techPercent` 40 and a reason, then 200, `close.techPercent` 40, the tech share $104 and `correctionCents` the change of the tech's balance for who was paid
- [ ] Given `techPercent` and a new amount together, when saved, then the split uses both (parts back, then the new percent) and one correction entry is written
- [ ] Given no `techPercent`, when saved, then the split uses the saved percent (as before)
- [ ] Given `techPercent` 37.5, -1 or 101, when sent, then 400 `validation_failed` and nothing is saved
- [ ] Given the same `Idempotency-Key` with the same body, when sent again, then the same answer and one entry; with another `techPercent`, 409 `idempotency_key_reused`
- [ ] Given parts above the amount, when the percent changes, then the loss is shared by the new percent; the B78 confirm is asked as for an amount fix
- [ ] Given `previewJobCorrection` with `techPercent` only, when read, then `after` is the saved amount split with that percent, and saving it answers the same shares; `techPercent` 101 is 400
- [ ] Given a tech, when they send `correctJobAmount` with `techPercent`, then 403; the owner of business A on a job of business B gets 404
- [ ] Given a job not done, when its percent is corrected or previewed, then 409 `illegal_status_change`

## Web

- [ ] Given a done job and the owner with `job.change_amount_after_close`, when the drawer opens, then the Tech share row shows "<percent>%" and a "Change" link
- [ ] Given Change, when pressed, then the row shows the whole-percent stepper (− and +, "Whole percents, 0 to 100") starting at the saved percent; it never goes below 0 or above 100
- [ ] Given a changed percent, when the preview answers, then the lines read "<tech> gets <before> → <after>" and "Business keeps <before> → <after>"
- [ ] Given a changed percent, a reason and an empty amount box, when the owner presses Save correction, then `correctJobAmount` is sent once with the saved amount, the `techPercent` and the reason
- [ ] Given the percent back at the saved value and no new amount, when the card shows, then Save correction is off
- [ ] Given a failed save, when Save is pressed again with the same amount, percent and reason, then the same `Idempotency-Key` is sent; a changed percent gets a new key
- [ ] Given a save that worked, when the drawer reads again, then the stepper closes and the row shows the new percent
- [ ] Given the Team member drawer, when it shows the Tech share card, then it uses the moved stepper and works as before

## Out of scope (product questions for Edan, `needs-edan`)

- **Tell the tech** when their share of a closed job changes (design info line "and tells
  Dani"): no correction notifies the tech today (B240, B259 Out of scope; B197 only for an
  answered ask). Same question as for amount fixes
- **"business default"** next to the percent: a done job keeps only the percent it used, not
  where it came from (B240 Out of scope)
- Changing the percent of a done job from the phone (no design)
- Setting `job_percent` (the open job's choice, B65, B187) from this change
