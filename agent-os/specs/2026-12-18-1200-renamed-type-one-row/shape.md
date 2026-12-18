# Shape: renamed job type shows as one row in month breakdowns (B238)

From B112 (edit job types, spec `2026-12-15-2100-edit-job-types`, Out of scope) and Edan's answer
on issue #342 (2026-12-18): "merge the old and new versions into one row under the current name".

## Today

B112 keeps a job's old name and price by versions: renaming (or repricing) a type that jobs use
archives the row and adds a new one; the old row's `replaced_by` names the new one. Month
breakdowns group by the job's own type row, so the old and new versions show as two rows.

## Change (database only, no route change)

- New jobs door `jobs.latest_job_types(business)`: for every job type row of the business, the
  newest version reached by walking `replaced_by` (its id and name). Granted to no one
- `analytics.breakdowns_of` (owner's `profit_by_job_type` and the `top_job_type` highlight) and
  `analytics.my_month_of` (a tech's "My month" `by_job_type`) group by that newest version:
  one row, its id and current name, sums of all versions
- `jobs.done_in` and `jobs.done_by_tech_in` stay as they are: they give each job's own type
  (B112: the job keeps the old name)
- A type renamed and then archived: its row shows the last version's name
- Answer shapes, contract and app code do not change

## Not changed

Board, work view, ledger line, archive and export lists, notification titles: each job still
shows the name it was created with (B112). `analytics.monthly_stats` has no names and is not
read by type, so it needs no change.

## Risks

`latest_job_types` walks every type row of the business per call; a business has at most 200
live types plus archived versions, so this is small next to the jobs scan.
