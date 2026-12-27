# Shape: Import past jobs from Excel or CSV (B855 to B857)

Edan, 2026-12-27: the pilot owner keeps his jobs in Excel ("price, closing price, parts, net income, technician
payment, total in the end"). He wants them in Servlex without typing, in the right month and year, and he worries that
"a certain column is not the right one". Web only. Screens: `/mnt/project-files/jovi/import-jobs` (w01 to w13).

## The flow

1. **File**: drop an Excel (.xlsx) or CSV file, or take our template, or copy a text that makes any AI fill the template
2. **Columns**: every column with its first values, where it goes, and what we found. A column whose values don't fit
   what it is matched to stops the import. We ask when a date can be read two ways, or the file has more sheets
3. **Names**: techs and job types of the file, matched to the ones of the business
4. **Check**: jobs, charged, kept, customers, jobs by month, the first jobs, and the rows that stay out with the reason
5. **Done**: rows that stayed out can be downloaded, with the reason next to each. Undo takes the whole import back

Setup gets a last step "Bring in your old jobs", with Skip for now.

## Columns

Job date, Price charged, Customer name, Phone, Address, Job type, Tech, Price you quoted, Parts, Tech's pay,
What you kept, Notes, Don't import. **Needed**: date, price charged, and one of name,
phone, address or job type.

- Headers are matched by a word list, then the values must agree. "Price" is the price charged, unless the file also has
  a closing, final or charged price: then it is the one quoted
- A column is **wrong** when fewer than half of its filled cells fit (a date, a phone, a price)
- A `Total` column is not imported when the price charged is already matched
- A column we don't know goes to the job's note with its name ("Payment: Zelle"), so nothing is lost in silence
- `dateFromAbove`: a date written once a day may stand for the rows under it. We ask, and rows handed back have the date
- A sheet hidden in Excel is shown, and read only when the person ticks it

## A file with holes

- What the file doesn't say is said so: "Not known" for money, "No name", "Past job". Never $0, never a guess
- A number that leaves jobs out says how many: "Based on 280 of 312 jobs", "Without 3 imported jobs"
- Per job averages count only the jobs whose number is known. How customers paid leaves imported jobs out
- "100,50" is 100.50; "1.250,50" and "1.250" can be read two ways, so the row stays out
- One price over merged rows counts once: the other rows say they have no price

## Money: the file's amounts are kept, never split again

`charged − parts − tech's pay = kept`, within $1. Some owners write the tech's pay with the tech's parts already in it:
`charged − tech's pay = kept` is right too, then the parts are the tech's own.

- Tech's pay is missing and kept is there: tech's pay = charged − parts − kept
- Neither is there: what the business kept is **unknown**. The month's profit says "Not known", never a guess
- Costs above the price with nothing kept in the file: the row stays out
- Anything else: the row stays out, "Doesn't add up"

## Rows that stay out

| Needs a fix                                                                         | Stays out for good                                                |
| ----------------------------------------------------------------------------------- | ----------------------------------------------------------------- |
| no date, not a date, today or later, no price, not a price, no name or phone, not a | a total, canceled, same as another row (day, customer and price), |
| phone number, doesn't add up, too long                                              | already in Servlex                                                |

A row with no date and no customer is a total, and so is one whose name says only "Total" or "Monthly total". Nothing is dropped in silence: jobs and rows that stay out add up to the
rows of the file, and each one is in the list with its row number and reason (`nothing_about_it`: no name, phone, address
or job type). A job that is in Servlex on the same day with another price is shown before the import (`maybeTwice`).

## API (module `jobs`, permission `import.run`)

The file goes with every call and is never stored. The API reads it and decides; the page only shows.

| Route                                  | Body                                                           | Answer                                         |
| -------------------------------------- | -------------------------------------------------------------- | ---------------------------------------------- |
| `POST /v1/job-imports/check`           | `businessId`, `file {name, base64}`, `choices`                 | the whole picture, writes nothing              |
| `POST /v1/job-imports`                 | the same, `id` (made by the page), `seen {jobs, chargedCents}` | the import; the same `id` again answers it too |
| `GET /v1/job-imports?businessId`       |                                                                | imports not undone, newest first               |
| `POST /v1/job-imports/{importId}/undo` | `businessId`                                                   | what was taken back; again answers the same    |

Errors: 422 `import_unreadable` (`details[0].message`: `not_supported`, `password`, `broken`, `empty`, `too_many_rows`,
`too_big`), 409 `import_changed` (not what the person saw), 409 `import_not_ready` (a column or question is open),
404 `not_found`, 429. Body limit 4.5 MB on these two routes only, after the login is checked; file 3 MB, 5,000 rows, 12 MB unzipped; 120 reads an hour.

## Database

- `jobs.imports`: one row per import (file name, who, counts, months, `undone_at`). RLS, no grant
- `jobs.jobs`: `import_id`, `import_row`, `imported_tech_name`, `imported_customer_name`. `jobs_close_money` lets an
  imported job have an amount with no payment method, no payer and no percent, and both shares or none
- An imported job is `done`, `closed_at` = `scheduled_at` = noon of its day, `tech_id` null. So a tech never sees it, and
  no ledger line, event, email, notification or review request comes from it. The tech's name is text on the job
- Customers: a phone that is known keeps its customer untouched, a new one is added. No phone: the name stays on the job
  only, under a customer row that is hidden, as we can't tell two people of one name apart
- `analytics.monthly_stats.jobs_share_unknown`: a month with any answers `business_profit_cents` null
- `analytics.history_months` starts at the oldest imported job, not only when the business joined
- `keptUnknownJobs` in insights is there for the month, each job type, each area and customers who come back
- The calendar, Today, balances, jobs to settle and techs' own pages leave imported jobs out
- Exports: an imported job has its day and no time, and its tech's name; the tech summary says "(imported)"
- Insights leaves unknown shares out of "kept" and answers `keptUnknownJobs`, and leaves imported jobs out of busy hours
- Estimates, invoices, receipts and corrections answer as if there were no such job: the money is the file's
- Undo: the jobs and only the customers this import added that nobody changed and that have no other job. What they held
  is cleared. Job types it added go when no other job uses them

## Decisions (Claude, small and reversible)

- Rows are fixed in the file, not on the page. The download keeps every column, so it can be imported again
- The same row twice is one job; two real visits of one customer on one day with one price must be told apart by hand
- Job numbers go on from the last one, by date
- A job type that isn't there is added with a wrench icon and 60 minutes. A row with none goes to "Past job"
- `.xls` (Excel before 2007) is not read: the page says to save it as .xlsx

- Each row with no name and no phone counts as a new customer in "New and returning": we can't know who it was
- Someone with no phone in the file can't be erased one by one: Undo takes their name away
- The answer to a tech's name in the file is text: a member who changed their name since keeps the old one there
- "Customer since" on the phone is the day the customer came into Servlex, not their oldest job
- A tech who left is a name on the job. Imported jobs are not in any tech's own numbers

## Out of scope

Fixing cells on the page, importing open jobs, WhatsApp messages, an MCP server, the phone (it only shows them).
