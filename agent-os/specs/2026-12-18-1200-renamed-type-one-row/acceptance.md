# Acceptance: renamed job type shows as one row (B238)

Source: issue #342 (Edan, 2026-12-18), B112 Out of scope. Database lines are pgTAP tests in
`supabase/tests/renamed_type_one_row.sql`.

- [x] Given jobs done this month under a type's old and new versions, when the owner reads the month breakdowns, then profit by job type has one row with the current id and name and the summed jobs and profit
- [x] Given a type renamed twice, when the owner reads the month breakdowns, then all three versions are one row under the newest name
- [x] Given a type renamed and then archived, when the owner reads the month breakdowns, then its jobs are one row under the last name
- [x] Given the merged row is the top type and another type also made money, when the owner reads the month breakdowns, then the top_job_type highlight names the current id and name with the summed profit
- [x] Given a tech did jobs under a type's old and new versions, when the tech reads the month, then My month by job type has one row with the current id and name and the summed earnings
- [x] Given a renamed type, when a job of the old version is read through jobs.done_in, then it still shows the old name (B112)

## Permissions

- [x] Given Bob Locks with its own Car lockout type, when Bob reads his breakdowns, then only his one row shows under his type's id (the walk stays in the business)
- [x] Given two businesses each with a Car lockout type, when Key Pro reads its breakdowns, then only its own three rows show
- [x] Given jobs.latest_job_types, when anyone but the owner runs it, then it is refused (granted to no one)

## Out of scope

- Merging two different types the owner thinks of as one (no link between them)
- Lists of single jobs (board, archive, export, ledger): they keep the job's own name (B112)
