# Shape: one rule for a lost answer, and a job by its exact number (B745)

Leftovers of the reviews of #988 (B733), #989 (B710) and #991 (B732). No new look, word, table or permission.

## One rule: `mayHaveWorked`

It moves from `auth/delete-account-steps.ts` to `contract/client.ts`, next to `ApiResult`, and leaves the `auth` door.
Same body, same export of `@jovi/shared`. Two places still have a rule of their own and guess wrong:

| Place                                               | Today                                                               | New                                                                                                    |
| --------------------------------------------------- | ------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| Feedback, web and phone (`feedback-steps.ts`)       | A 5xx says "We couldn't send it."; no API URL says "couldn't check" | A 5xx: "We couldn't check that it was sent. Try again."; no API URL: "We couldn't send it. Try again." |
| The logo's last call (`sendBusinessLogo`): `unsure` | Only when no answer came                                            | `mayHaveWorked`, so a 5xx and a 200 we can't read too                                                  |
| Settings, the Logo row: upload and Remove           | Always "did not upload" / "was not removed"                         | See below                                                                                              |

- `finishBusinessLogo` saves the logo first and signs its link after. So its 503 `storage_unavailable` means **saved**, and
  today Settings says it did not upload, with the old logo beside it
- **The Logo row, when it may have worked**, reads the logo again. The logo that was sent, by its id (after Remove: none), means it
  worked: it shows and there is no red line. Another logo, or a read that fails: `ui.noAnswer`, "We can't tell if this
  worked. Check your connection and try again." The row stays busy until that read ends. After `session_ended` nothing is read: it would be in the next person's name (B390)
- A start or a PUT that fails still says "The logo did not upload. Try again.": the last call was never made
- Setup needs no change of its own: it gets `unsure` and says "Your logo may not be saved. Check it in Settings."
- Feedback is safe to send again: the same words keep their key (B328). A 429 keeps its own line

## A job by its exact number (API half)

`q: "#1042"` also finds phones with 1042 in them, and addresses and notes with "#1042" (B155 wants that in the search box).
Phones are kept with +1, so 1212 is in every New York (212) number: the web can read 10 pages and still not find job 1212.

Contract, `searchJobsTable` (`POST /v1/jobs-table/search`, `job.view_all`), one new body field, in this PR's spec commit:

- `number` (optional, int32 from 1001): only the job with this number, exactly. Together with the other filters, all must
  match. Nothing found is an empty page. Below 1001 or not whole: 400 `validation_failed`. Answer and errors as today

Database, `20261228170000_jobs_table_number.sql`, function only: `jobs.jobs_table` gets `job_number integer default null`
as its last argument, a condition in `found`. Drop and create with the same grants, as in `20261225183000`; the API
version before this one still works. `jobs.matching_jobs` and `searchJobs` stay as they are.

## New job asks again

`useNewJob` asks the customer lookup again when another read of the form is refused, but the team read of B710 is not in
that list. It goes in (each new refusal asks again, also after an earlier one), and so does the tax rate read, which has the same gap. That read answered a refusal as "none saved" (`ui/tax-rate.ts`);
it now keeps the refusal, and `taxRateReadQuery` shows it to New job. The other pages still get null.

## Defaults (autopilot, Edan can change)

- Feedback's 5xx says "couldn't check", as for a lost answer
- The Logo row uses the web's general line for a lost answer, not a new one

## Left

- **The web still reads up to ten pages**: `findJobRow` in `apps/web/src/features/jobs/api.ts` is in #1032. After it merges:
  send `number` in place of `q` and drop the loop for a number (the calendar's search by start keeps it). Until then
  nothing uses the new field

## Out of scope

- `isNetworkFailure` of the web and the lines that use it; "Try again" words of other settings rows
- What the search box finds for "#1042"; `number` in `searchJobs`

## Touches

`packages/shared/src` (`contract/client.ts`, `contract/jobs.ts`, `auth`, `feedback-steps.ts`, `customer-edit.ts`, `job-type-save.ts`, `index.ts`),
`apps/web/src/features/ui` (`business-logo.ts`, `tax-rate.ts`), `apps/web/src/features/settings`, `apps/web/src/features/new-job`,
`apps/web/src/features/setup` and `apps/mobile/src/features/help` (tests only), `apps/api/src/modules/jobs`, `apps/api/openapi.yaml`,
`supabase/migrations`, `supabase/tests`. Tables: none changed; reads `jobs.jobs`.
