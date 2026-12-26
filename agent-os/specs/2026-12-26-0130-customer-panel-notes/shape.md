# Shape: job notes in the web's customer panel (B650)

F8 says "past jobs, amounts, notes". The API sends the notes since B580
(`../2026-12-24-0910-customers-last-served/`), the phone shows them, the web's panel does not yet.

## What changes

`POST /v1/jobs/search` already answers `notes` on each row (`jobSearchRowSchema`), and the panel already asks with
`customerId`. No API or contract change.

- **Row**: the notes are one more line of `DrawerOpenRow`'s `line`, after a line break, as on the phone. The list
  stands in a `whitespace-pre-line` box in `CustomerDrawer.tsx`, so line breaks show; the row already breaks long words
- **No new word** in `i18n`: the notes stand alone, as on the phone
- **Fake**: `searchJobs` in `apps/web/test/people-api.fake.ts` answers `notes: null` for every row. It must take a job's own notes

## Privacy

Notes can hold a gate code. The API gives them only with `customerId`, and only to a caller with `job.view_all` and
`customer.view` in that business. The web shows what came and never works out a right itself.

- The page picks a business where the caller has both actions (`customersBusiness`), as today
- Notes live only in the jobs read, which leaves memory when the panel closes (`gcTime: 0`). Never in a URL, a log or storage
- **Jobs refused, any page**: `createQueryClient` drops every page of that read
- **Customer's own read refused** while their row is still in the list: the panel stays, as today, but the notes hide until
  that read is good again. Use `useWasRefused`, not the error: a new try clears the error

## Decisions (Autopilot default, Edan can change)

- Notes show whole, not cut: at most 1,000 characters, and the phone does the same
- Notes show on every status, also canceled, as the API sends them
- A job has one notes field, so "several notes" means several jobs, or several lines in one

## B703

B703 ("old pages are dropped after a refusal") is marked "Before B650" and is still `ready`. The refusal lines here cover
it for the jobs in this panel, so the notes do not ship without it. This PR closes both rows.

## Touches

`apps/web/src/features/customers`, the fake in `apps/web/test`, two lines of `apps/web/AGENTS.md`. No tables.
