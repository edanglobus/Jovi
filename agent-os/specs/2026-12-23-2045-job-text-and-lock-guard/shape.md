# Shape: feat(jobs): safe text and locks on job calls [b552 b553]

Two follow-ups from the review of #819 (`2026-12-23-1432-job-text-and-address-rules`). No new route,
error code, table or permission.

## B552: the other texts

A NUL or half a surrogate pair reaches Postgres and ends as a 500; other control characters are saved and
hide text. Now 400 `validation_failed` on the field, with the rules `contract/jobs.ts` already has.

| Field                       | Routes                                                                              | Rule                          |
| --------------------------- | ----------------------------------------------------------------------------------- | ----------------------------- |
| `parts[].name`              | `closeJob`, `previewJobClose`                                                       | `cleanLine`                   |
| `name`                      | `addJobType`, `editJobType`                                                         | `cleanLine`                   |
| `q`                         | `searchCustomers`, `searchJobs`, `searchJobsTable`, `exportJobs`, `queueJobsExport` | `cleanLine`                   |
| `name`, `lastAddress`       | `editCustomer`                                                                      | has `anyControl`, gets halves |
| `reason`, `cancelReason`    | `cancelJob`, `closeJob` customer canceled                                           | as `notes`: lines, tabs stay  |

- `cleanLine` and the notes rule are private to `contract/jobs.ts`. `customers.ts` and `ledger.ts` need them
  too: move them to one contract file, not exported from the package. Watch for an import loop
- **Only inputs.** `partLineSchema` is also in answers (`closeSchema`). It stays as it is; the two bodies take
  a new input schema, so an old close with a tab can still be read
- Trim first, so a tab at the ends is dropped, not refused. Length limits don't change

Where the apps clean, before the new rule can refuse a paste:

| Text                        | Place                                                                                                    | Helper       |
| --------------------------- | -------------------------------------------------------------------------------------------------------- | ------------ |
| Part name                   | `packages/shared/src/close-job.ts` (`addPart` blank check, `partLines`), both apps                       | `oneLine`    |
| Reasons                     | web `jobs/cancel.ts`; phone `board/cancel.ts`, `tech-job/close-form.ts`                                  | `cleanLines` |
| Job type name               | web `ui/job-type-save.ts` `fieldsOf` (the phone has no such form)                                        | `oneLine`    |
| `q`                         | web `ui/search.ts` `searchText`; phone `search/search-box.ts`, `search/search.ts`, `customers/customers.ts` | `oneLine` |

Phone `board/cancel.ts` cuts the note at 250 characters, which can split an emoji: clean after the cut.

**Offline closes (money).** `tech-job/close-outbox.ts` checks the whole saved list with `closeJob.body`: one
entry that fails makes the list count as broken, and every waiting close is lost. So the read first cleans the
part names and `cancelReason` of each saved close, in today's list and the B28 one, as `fromOldUri` does for
photos. The key stays. An older app that sends a tab gets a 400 and keeps the close as not sent.

**Edit forms: nothing to do.** The backlog row asks that they clean saved custom fields. Web `jobs/edit.ts` and
phone `owner-job/edit-job.ts` send type, time and length only, and `customFields: {}` with a new type. A
form that sends saved custom fields later must use `oneLine`. No app calls `editCustomer` yet.

## B553: own job before the lock

`move_status`, `close_check` and `estimate_job` lock the row, then check it is the caller's. A tech who knows an
id can hold or wait on any job of the business. The own-job rule goes into the `where` of the locking read:

```sql
and (j.tech_id is not distinct from auth.uid() or (select platform.can(<business>, 'job.view_all')))
for update
```

Postgres locks only rows that match, and checks the `where` again on the new row after a wait, so one
read does both (`jobs.take_back` does this already; tried on Postgres 16). The check after the read goes away.

Migration `20261224010000_own_job_before_lock.sql`, `create or replace` with the same signatures, so grants
and `business_isolation.sql` stay:

| Function                                                      | Newest body                              | Used by                                                      |
| ------------------------------------------------------------- | ---------------------------------------- | ------------------------------------------------------------ |
| `jobs.move_status(uuid, uuid, text, double precision x3)`     | `20261214030000_job_status.sql`          | `moveJobStatus`                                              |
| `jobs.close_check(uuid, uuid, text)`                          | `20261223227000_owner_close_early.sql`   | `jobs.close_view`, `jobs.close_job`                          |
| `jobs.estimate_job(uuid, uuid, boolean)`, both branches alike | `20261222140000_estimates.sql`           | estimate reads and writes, `jobs.invoice_job`                |

Answers don't change. The action check still runs first (42501, a 403), and a job that is missing, of another
business or of another tech is still `not_found` (404; `estimate_job` answers null).

## `jobs_read` asks for `customer.view` too

The policy opens the whole row (address, notes, customer id) to `job.view_all`. It gets a second
`business_id = any ((select platform.my_business_ids_with('customer.view'))::uuid[])`.

Who is affected: no one today.

- Only two roles exist and no route makes another. Owner holds both actions. Technician holds neither and
  reads through `jobs_read_given`, not touched
- `jobs` is not in the Data API, and the API reads through definer functions, which skip row policies
- `job_events_read` and `job_parts_read` look the job up as the caller, so they narrow the same way
- `board_changes_read` does not read `jobs.jobs`: the board signal stays with `job.view_all`, like the board

If a pgTAP file reads `jobs.jobs` as a role with `job.view_all` only, check why before you touch it.

## Our defaults

- Reasons keep tabs and line breaks: both phone reason boxes take several lines, so an installed app would
  get a 400 for pressing Enter
- `q` is refused, not cleaned, by the API, as the row says; the apps clean it
- A close whose first send was saved by the server but never answered, with a tab in it, is sent again with a
  cleaned body: the same key with another body is refused. The job is closed already, so no money is lost
- An export queued with a tab in `q` just before the deploy ends as failed; the person asks again

## Docs and other open PRs

- `standards/database/rls.md` and `supabase/AGENTS.md`: the new `jobs_read` rule, and "own-job rule in the
  `where` of the lock"
- #841, #842, #843, #844 change none of the app files above. #844 changes `packages/shared/src/index.ts`: no
  new export is needed here
