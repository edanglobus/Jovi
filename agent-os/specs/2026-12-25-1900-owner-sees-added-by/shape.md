# Shape: the owner sees who added a job, a tech sees their own note (B438, B601)

Slice of `../2026-12-22-2200-tech-web-accounts/` ("A tech adds a job for an owner"). API from B435, phone form from B436.
Pictures: `design/v4/tech-accounts/web-owner-added-by.png` (351:4153). It has the older side panel, so its "Added by"
goes into today's panel (`design/v4/side-panel`). The phone has no picture.

## What the answers carry today

| Need                   | Today                                                                                                   | Change                 |
| ---------------------- | ------------------------------------------------------------------------------------------------------- | ---------------------- |
| Owner: who added it    | `getJobDetail`: the first `timeline` entry of an added job is `null` to `accepted`, with `byName`, `at` | none: read it          |
| Owner: the notice      | `listNotifications`: `jobId` and `addedJob` (name, start, `customerHasOpenJob`)                         | none: use it           |
| Tech: is the note mine | `getJobWork`: nothing true. The owner may have changed the note since                                   | one field, `isOwnNote` |

Only `jobs.add_own_job` makes a job that starts accepted (`create_job` starts at `new`), and a test pins its event. So the
rule is one function in `@jovi/shared`, `addedByTech(timeline)`: `{ name, at }`, or null. Both apps use it.

## Owner, web

- **Details** starts with "Added by": "Dani Reyes · Today, 2:10 PM" (`dayTime`), at every status, also without `customer.view`
- **History** says "Added by Dani Reyes" where another job says "Created by"
- No name now (deleted account): "A tech", and "Added by a tech" in History
- Edit, cancel and the rest of the panel stay as on any accepted job: nothing asks who added it

### From the notice

- A `job_added` row says "Dani Reyes added a job" and is a link to `/jobs?job=<id>`. When the customer had another open job, a line
  says "This customer already has an open job"
- It is a link only when `addedJob` is there and Jobs shows that business (`viewAllBusiness`). Else the row is plain, as today
- A press closes the bell's panel and marks the notice read (a failed mark only leaves the dot, as Download does)
- `/jobs?job=<id>` opens the panel over the list as it is. The list may not hold the job: its row is then found by its number
  (`searchJobsTable`, `q: "#1042"`, as Today does), the number from the detail read
- A wrong id is dropped; `month`, `view` or `estimates` in the URL wins. Closing the panel, opening another job, a new filter or
  another business leaves the URL
- The job can't be read (gone, refused, no answer): a banner over the list with Try again

## Owner, phone

- **Owner job**: one line under the customer in the head: "Added by Dani Reyes · Today 2:10 PM"
- **Past job**: its first history line says "Added by Dani Reyes", not "Accepted by"
- **The notice opens the job in PR 912** (B584). Nothing in `features/notifications` here

## Tech, phone (B601)

The row "Note from the office" says "Your note" when `isOwnNote` is true. Else, or with no field, it stays as today.

`getJobWork` (`GET /v1/jobs/{jobId}/work`, `job.update_status`, errors unchanged) gains next to `customFieldList`:

    isOwnNote: z.boolean().optional()
      .describe("The caller added this job and nobody else changed its notes since. Missing in a copy saved by an older app")

- Optional, so copies saved on phones and an API one version behind still parse. The API always sends it
- **Migration** (functions only), named after the newest one, open PRs too (now 20261225230100 of PR 920):
  - `jobs.is_own_note(saved jobs.jobs)`, granted to no one: a `jobs.tech_adds` row of `auth.uid()` for the job, and no
    `jobs.jobs.update` row in `audit.log` for it with `notes` in `changed_columns` by anyone else. Index: `log_business_row`
  - `jobs.work_view` as in `20261223213200`, plus `is_own_note`. Its own-job and status rules stay
- It tells the tech nothing new: an owner's edit already sends them `job_changed`

## Defaults (autopilot, small and reversible)

- After the owner edits the note it reads "Note from the office" again: "Your note" over words they never typed would be wrong
- "Added by" is in Details, not in the head, whose line is full
- Only `job_added` rows are links on the web

## Out of scope

- Other web notices that open their job, and `customerHasOpenJob` on the phone: new rows
- Add a job on the web (B437), "Wrong business?" (B439), "Added by" in the Jobs table or on Today

## Touches

`packages/shared/src` (`contract/jobs.ts`, `added-by.ts`, `index.ts`), `apps/api/openapi.yaml`, `apps/api/src/modules/jobs`
(`job-work` only), `supabase/migrations`, `supabase/tests`, `apps/web/src/features/{jobs,notifications}`, `apps/web/src/i18n/en.ts`,
`apps/mobile/src/features/{owner-job,past-job,tech-job}`, `apps/mobile/src/i18n/en.ts`. Tables: none changed; reads
`jobs.tech_adds`, `audit.log`.

- **PR 916** changes `drill.ts`, `use-jobs.ts` and `jobs-page.tsx`: build the link after it merges
- **PR 920** changes `use-open-job.ts`, `use-job-panel.ts` and `jobs.ts`: leave those lines alone, merge and keep both
- **PR 912** plans a done and a canceled state in `OwnerJobScreen`: here only `owner-job.ts` and one line in the head
- App size: about 16 KB left. At most 1 KB here: no new component, screen or read
