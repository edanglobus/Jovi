# Acceptance: Job percent, the owner's split percent on one job (B65)

Each line becomes one test with the same words. Tests are written before code.
Traces: product-spec F4 ("default 35%, overridable per tech or per job") and 8.6 ("Manage techs
and split percents": owner only), V0 acceptance F4 ("Job percent beats tech percent, which beats
the business default", "Percents are whole numbers 0-100; 37.5% is rejected"), the glossary
"Split", the B65 backlog row.

## Set and clear

- [ ] Given an open job with no percent, when the owner sets its percent to 50, then the answer shows jobPercent 50
- [ ] Given a job at 50%, when the owner sets its percent to null, then the answer shows jobPercent null
- [ ] Given a job at 50%, when the owner sends 50 again, then they get 200 with the same answer and no new audit row
- [ ] Given an open job, when the owner sets its percent to 0 or to 100, then it is saved
- [ ] Given a job in each open status (new, offered, accepted, on the way, arrived), when the owner sets its percent, then it is saved
- [ ] Given a job with no tech yet (new or offered), when the owner sets its percent to 50 and a tech later closes it, then the split uses 50

## The close uses it

- [ ] Given a tech at 35%, a business default of 30% and a job at 50%, when the tech closes it for $200 with $40 parts paid by the tech, then the tech share is $120 ($40 + 50% of $160), the job keeps tech_percent 50 and the ledger line matches
- [ ] Given a tech with no own percent, a default of 30% and a job at 0%, when the job is closed for $100, then the tech share is $0 and the business share $100
- [ ] Given a job at 100% closed for $40 with $50 parts paid by the business, then the tech carries the whole $10 loss (tech share -$10)
- [ ] Given a job whose percent was set to 50 and then to null, when it is closed, then the tech's percent is used
- [ ] Given a job with no percent, when it is closed, then the split is the same as before this item (tech percent, else the default)
- [ ] Given a job at 50% that the tech closes as customer canceled, then no money is written, as before
- [ ] Given a job at 50%, when the close preview is asked, then it shows techPercent 50 and the shares close would write

## Closed jobs keep their percent

- [ ] Given a done job, when the owner sets its percent, then they get 409 `illegal_status_change` and the job, its shares and its ledger line are unchanged
- [ ] Given a canceled job, when the owner sets its percent, then they get 409 `illegal_status_change`
- [ ] Given a job closed at 50% (job percent), when the owner corrects its amount, then the correction splits with 50
- [ ] Given a job percent change, when it is saved, then no ledger line is written

## Audit

- [ ] Given the owner changed a job's percent from null to 50, when the audit log is read, then it has one update row on jobs.jobs by the owner naming job_percent, with old null and new 50 not masked

## Errors

- [ ] Given a percent of 37.5, 101, -1 or "50", or a missing jobPercent, when sent, then 400 `validation_failed` and nothing changes
- [ ] Given a jobId that does not exist, a removed (soft deleted) job, or a job of another business, when the owner sets its percent, then 404 `not_found`
- [ ] Given the database function, when it gets a percent outside 0-100, then it answers `invalid_percent` and nothing changes

## Permissions

- [ ] Given a tech of the business, when they set the percent of their own job or any job, then they get 403 `permission_denied` and nothing changes
- [ ] Given the owner of business A, when they set the percent of a job in business B, then they get 404 `not_found` and B's job is unchanged
- [ ] Given a signed-in person with no business, when they call the route, then they get 403 `no_business`
- [ ] Given a removed business and a token issued before the removal (up to one hour old), when its owner sets a job's percent, then 403 `permission_denied` and nothing changes, same as other routes (derived)
- [ ] Given the database function, when a caller without `team.manage` in that business calls it directly, then it refuses and nothing changes
- [ ] Given the function, when grants are read, then only `jovi_api` may run it
- [ ] Given the `authenticated` role, when it tries to update jobs.jobs.job_percent directly, then it is refused

## Out of scope

- **Screens to set or see it** (follow-up row, B65 UI): the owner web job detail (W-series) and the
  phone owner job screen have no approved design for a job percent. Until then the percent is set
  through the API only
- **Percent at create job**: `createJob` is `job.create` (dispatcher in V2, who may not manage
  percents), so setting it in the create form needs its own decision with the screen follow-up
- **Showing the job percent on job reads** (`jobSchema`, board, work, calendar): the follow-up
  screen row adds it where the design shows it. The close answer already shows the percent used
- **Changing the percent of a closed job**: only the owner's amount correction (B17, keeps the saved
  percent) and the tech's fix request (B69) change a closed job
- Percents by job type, flat amounts or other split rules (product-spec "Split rules are a
  strategy", later)
