# Acceptance: Job percent screens (B187)

Each line becomes one test with the same words. Tests are written before code.
Traces: product-spec F4 and 8.6, V0 acceptance F4 (order, whole percents, rounding), the B65 spec,
designs S.4 and S.5 (`mobile/new-settle-ups-job-share-and-give-backs`) and the web New job drawer
(`web/new-team-actions-job-money-insights-and-log-in-web`).

## API: job detail and percent preview

- [ ] Given an open job with a quoted price of $180 and a job percent of 40, when the owner reads its detail, then it shows quotedPriceCents 18000 and jobPercent 40
- [ ] Given a job with no job percent and no price, when the owner reads its detail, then jobPercent and quotedPriceCents are null
- [ ] Given someone who sees every job but does not manage the team, when they read a job at 40% in its detail, then jobPercent is null (split percents are owner-only, product-spec 8.6)
- [ ] Given a tech at 40%, a default of 35% and a job with no percent, when the owner asks the percent preview, then followPercent is 40, jobPercent null and percent 40
- [ ] Given a tech with no own percent and a default of 35%, when the owner asks the preview, then followPercent is 35
- [ ] Given a job with no tech, when the owner asks the preview, then followPercent is the default and techName is null
- [ ] Given a job at 50%, when the owner asks the preview without a percent, then percent is 50
- [ ] Given a job quoted $180 and jobPercent 40 asked, when the preview answers, then netCents 18000, techCutCents 7200 and businessKeepsCents 10800
- [ ] Given a job quoted $1.99 and 35% asked, when the preview answers, then techCutCents 69 and businessKeepsCents 130 (the tech's part rounds toward zero, as the close)
- [ ] Given a job with no quoted price, when the preview answers, then split is null
- [ ] Given a jobPercent of 37.5, 101, -1 or "x", when the preview is asked, then 400 `validation_failed`
- [ ] Given an empty jobPercent in the query, when the preview is asked, then it is read as not sent
- [ ] Given a done or canceled job, when the owner asks the preview, then 409 `illegal_status_change`
- [ ] Given a jobId that does not exist, a removed job or a job of another business, when the owner asks the preview, then 404 `not_found`
- [ ] Given the preview, when it is asked, then nothing is written (no audit row, no ledger line)

## Phone: Owner job

- [ ] Given the owner's Jobs list, when they tap an open job, then the Owner job screen opens for that job
- [ ] Given the owner's Jobs list, when they tap a done or canceled job, then nothing opens, as before
- [ ] Given an open job, when Owner job shows, then it has `#number · time`, the job type, `customer · address`, and the Status, Price ("Quoted on the phone") and Tech share rows
- [ ] Given a job on another day, when Owner job shows, then the header reads `#number · Mon D time`
- [ ] Given a job at 40%, when Owner job shows, then the Tech share row reads `40% · this job only`
- [ ] Given a job with no percent and a follow percent of 35, when Owner job shows, then the Tech share row reads `35% · business default`
- [ ] Given a job with no quoted price, when Owner job shows, then the Price row is not shown
- [ ] Given Owner job is loading, fails or is offline, when it shows, then it shows the loading, error with retry, or offline state card

## Phone: Tech share sheet

- [ ] Given Owner job, when the owner taps the Tech share row, then the sheet opens with "Tech share for this job" and "Changes this job only. Closed jobs keep the split they closed with."
- [ ] Given a job with no percent and tech Dani at 35%, when the sheet opens, then Business default is picked and reads `35% for Dani`
- [ ] Given a job with no tech, when the sheet opens, then Business default reads `35%` and the money line says "Tech gets"
- [ ] Given a job at 40%, when the sheet opens, then Custom for this job is picked at 40%
- [ ] Given Custom at 40%, when the owner taps + or -, then it moves by one and stops at 0 and 100
- [ ] Given a pick, when the preview answers, then the money card shows `Job $180 less $20 parts` $160.00, `Dani gets 40%` $64.00 and `Business keeps` $96.00 from the API
- [ ] Given no parts, when the money card shows, then the first line reads `Job $180`; with no quoted price there is no money card
- [ ] Given the pick equals the saved value, when the sheet shows, then Save share is off
- [ ] Given Custom at 40%, when the owner taps Save share, then setJobPercent is sent with jobPercent 40, the sheet closes and the row reads `40% · this job only`
- [ ] Given a job at 40%, when the owner picks Business default and saves, then setJobPercent is sent with jobPercent null
- [ ] Given the job closed meanwhile, when Save share answers 409, then it says the job is closed, the reads reload and the owner goes back to the Jobs list
- [ ] Given no connection, when the owner saves, then the pick stays and the sheet says to try again

## Web: New job drawer

- [ ] Given a business default of 35%, when the owner opens New job, then "Who gets it" reads `{when} · tech share 35% (business default)`
- [ ] Given the default read is loading or failed, when New job shows, then "Who gets it" shows the time only and the form still works

## Permissions

- [ ] Given a tech of the business, when they ask the percent preview of any job, then 403 `permission_denied`
- [ ] Given the owner of business A, when they ask the preview of a job in business B, then 404 `not_found`
- [ ] Given a signed-in person with no business, when they ask the preview, then 403 `no_business`
- [ ] Given a person without job.view_all, when they read a job detail, then quotedPriceCents and jobPercent are not shown to them (403 as before)

## Out of scope

- **Web job drawer of an open job: tech share row and Change** (needs design): the approved drawer
  for an open job (jobs-and-customers, Figma 71:1934) has no Money or Tech share card. Asked of
  Edan
- **"· business default" or "· this job only" next to a done job's percent in the web drawer**:
  the job does not save where its closed percent came from; showing it needs a decision. Asked of
  Edan
- **Setting the percent at create** (phone or web): no design has a control, and `createJob` is
  `job.create` (dispatcher in V2). Asked of Edan
- Owner job's "gave this job back" banner and Send to techs / Assign one tech buttons (B198,
  dispatch rows). A done job's Owner job screen. Board taps stay on Job actions
- Changing a closed job's percent: only the amount correction (B240, B260)
