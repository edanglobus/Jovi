# Shape: Job number per business (B155)

## Scope

Issue #150, coordinator default (a): a job number is a running number per business, counting up
from 1001, unique per business, shown as `#1042`. It is a display number, not the job id: ids stay
UUIDs, so the number gives nothing away across businesses. Product spec F10: "One search bar on
every list: customer name or part of phone, address, job number, note text"; B24 left job number
out until #150 was answered.

This item: the database column and counter, the number on the job answers the app shows a job
from, and job number search in B24's `POST /v1/jobs/search`. No screen.

## Database

- **Column** `jobs.jobs.number integer not null check (number >= 1001)`. Expand, backfill, then
  `not null`: existing jobs are numbered per business by `(created_at, id)` from 1001
- **Unique per business**: unique index `jobs_business_number (business_id, number)`, in its own
  migration (`standards/database/migrations.md`). Two businesses both have a `#1001`
- **Counter: a before-insert trigger** `jobs.set_job_number()` on `jobs.jobs`. When `number` is
  null it takes `pg_advisory_xact_lock` on the business (`hashtextextended('job_number:' ||
  business_id, 0)`), then sets `coalesce(max(number), 1000) + 1` for the business (read through
  the unique index). Why a trigger and not code in `jobs.create_job`: about 30 test and seed
  files insert into `jobs.jobs` directly; the trigger numbers every path, and `jobs.create_job`
  is not replaced
- **Race safe**: two creates in one business at once wait on the business lock, so they get two
  numbers in a row, never the same one; the unique index is the last guard. Creates in other
  businesses never wait. The lock is held only to the end of the creating transaction
- **Never reused**: deleted jobs (soft delete) keep their number and still count in `max`. A
  create that fails rolls back its number, so no gap comes from it. A replay of the same job id
  (`existing`) answers the saved number and takes no new one
- The number never changes after insert (an update trigger refuses a change, or the column is
  left out of every update path; the builder picks, the pgTAP line checks it)

## Answers (contract first, `packages/shared/src/contract/jobs.ts`)

No new route, so no drift issue. New in the contract:

- `JOB_NUMBER_START = 1001` and `jobNumberSchema = z.int().min(JOB_NUMBER_START)` described
  "Running number per business, shown as #1042; not the job id"
- `numberedJobSchema = jobSchema.extend({ number: jobNumberSchema })` (type `NumberedJob`)
- Field `number` on:

| Route                               | Where                                      |
| ----------------------------------- | ------------------------------------------ |
| `createJob` `POST /v1/jobs`         | `job` is `numberedJobSchema`               |
| `getBoard` `GET /v1/board`          | `boardJobSchema.number`                    |
| `searchJobs` `POST /v1/jobs/search` | `jobListItemSchema.number`; `q` matches it |

- **Why not `jobSchema` itself**: dispatch answers (`listOffers`, accept, assign) and the stored
  close and correct answers parse `jobSchema` through `jobRow`, and their tests live in modules
  other open PRs own. **Why not the work view**: the phone writes accept and status answers
  (`jobSchema`) into the `getJobWork` cache (`features/tech-job/offer.ts`, `use-job-work.ts`),
  so the work view gets the number together with them. `jobs.job_answer` gains the `number` key now (additive); `jobRow` keeps
  stripping it, and a new `numberedJobRow` in the jobs module reads it. A follow-up moves
  `jobSchema` itself to carry the number
- SQL: `jobs.job_answer` (adds `number`; `jobs.create_job` answers through it), `jobs.board_row` (adds `number`), `jobs.search_jobs` (item `number`, `q` match)

## Search (`q` in `searchJobs`)

- When `q`, trimmed, is digits with an optional leading `#` (`1042`, `#1042`, `# 1042`) and fits
  an integer, a job also matches when its `number` equals it exactly (not "contains": `#10` finds
  `#10` only, which no job has). This is an extra OR next to the B24 matches: `1042` still
  matches phone digits, address and notes as before
- Scope is B24's unchanged: a tech finds only jobs they hold, a business never sees another's
  `#1042`. The number is not personal data (8.6), so no 24 h rule applies to it
- `q` description in the contract: "Part of the customer name, phone digits, address or notes,
  or a job number (#1042)"

## App fixtures (test data only)

`numberedJobSchema`, `boardJobSchema` and `jobListItemSchema` gaining a required field breaks
typecheck in app test factories typed with them (checked: `pnpm turbo run typecheck
--continue` after the contract change). Each gains one `number: 1001` default line, no
app code: `apps/mobile/src/features/{board,history,customers,my-schedule}/*.test.ts`,
`apps/web/src/features/jobs/pages/jobs-page{,.dom}.test.tsx`, `apps/web/test/board.fake.ts`. Overlaps PR #216 (web customers) on fixture lines; keep both sides on merge.

## Decisions (autopilot, small and reversible)

- Order of the backfill: `(created_at, id)` per business
- The API sends the bare integer; the app formats `#1042` (one place, with the screens row)
- Number match is exact, not prefix

## Out of scope (follow-up rows for the run)

- **Screens showing `#1042`**: phone job screen, board rows, history and customer job rows, and
  web board and Jobs table rows. Rows: B121 (web board rows, now only customer name left), and a
  new row "Show job number #1042 on phone job, board and list rows (F1, F10)" (needs B155)
- **Work view and dispatch answers** (`getJobWork`, `listOffers`, accept offer, assign): move `jobSchema` itself to carry
  `number` and update dispatch, messaging and ledger test rows. New row "Job number on every job
  answer: jobSchema carries number (work view, dispatch offers, status, cancel, close, correct)" (needs
  B155; after the open dispatch PRs merge)
- `moveJobStatus`, `cancelJob`, `closeJob`, `correctJobAmount` answers: same follow-up row (close
  and correct replay stored answers saved before the number)
- Calendar and My schedule blocks, the Excel export (B27) column, ledger lines "· #1042" (B142
  follow-up): rows when a design shows the number there
- Any `J-` prefix or a number the owner picks the start of: not in #150
