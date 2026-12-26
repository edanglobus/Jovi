# Shape: a refused job panel keeps nothing (B733), small finds of #923 and #930 (B699)

"Refused" is `isGoneCode`: `not_found`, `permission_denied`, `no_business`. No contract, table, permission or new word.

## The panel (B733)

Since B566 and B708 a refused detail takes the customer's name, phone and address. Still on screen, from the row the
panel holds (`useOpenJob`): the job type, number, status, time and tech in the head, and what a form or check says.

While `detail.refused`, also while it is asked again or gets a 500, `JobDrawer` draws nothing of the job:

- Title "This job didn't open", no line above or under it, no links, no buttons. Body: "It may be gone. The jobs list
  still works." with Try again, or the loading line while it is asked (`jobs.linked.*`, today's words)
- **Close the job** stays open with what was typed, as today (B566). Its Back says "Back to the job" (`jobs.close.back`), no name
- **Resend to, Correct the amount, Tech busy, the parts check of a correction, Cancel this job? and the full size
  photo** don't show: they name the tech, the amount or the job type. Edit job already goes
- The hooks keep the job's id and row, so a call on its way still lands and "Job closed" still shows (B700)
- The job read again: the panel is back, with the form that was open and what was typed in it
- A check or the photo open at the refusal is closed for good: it doesn't come back with the job (`useNoChecks`)
- Calendar and Today: a job refused before its row was read says the same, not its name (`JobSide`)
- One change in the shared drawer: Jobs, another business's job, Calendar, Today, Customers and Team all get it

A failure that is no refusal (a 500, offline) keeps the head, as today.

## Finds of #923 and #930 (B699)

The PRs have no review comment on these three. They are read from the row's words and the code:

- **A linked job refused while open**: B708 tested it for another business only. Here for the page's own business
- **Find a job by its exact number**: `q: "#1042"` also finds addresses, notes and customers whose phone holds 1042.
  The web takes the row by id, but only from the first 100. It now reads the next pages (`cursor`) until the job is
  found or the pages end. The same for a job opened from Today (`readJobRow`): one function for both (`findJobRow`, the
  calendar's search by start too). At most 10 pages of 100, then it is not found; a closed panel asks no next page
- **An email typed by a former office person**: `customers.email_added_by` asks what the person can do _now_, so once
  they are off, removed, erased or have deleted their account, the card says "Added by" as if a tech had typed it. It now asks
  their newest membership here, live or ended: its role has `job.create` means the office typed it, no line

## Database

One migration, functions only, named after the newest of all open PRs (now `20261227150000` of #985):

- `identity.last_role_can(business, person, permission_key) returns boolean`: the role of the person's newest membership here
  (live first, then `created_at`) has the action. Not a permission check, for display only. Granted to no one
- `customers.email_added_by`: as in `20261226140000`, with it in place of `platform.person_can`

`getCustomer` and `editCustomer` answer the same shape; `emailAddedBy` is null for these emails, as its contract says.

## Defaults (autopilot)

- Autopilot default (Edan can change): the panel stays open and says so, it doesn't close by itself: a typed close stays
- An office person who came back as a tech counts as a tech, one whose role lost `job.create` too
- Two older tests said the job type stays in a refused panel (`close-job-stays`, `customer-job`): they now say it goes

## Out of scope

- What the search box finds for "#1042": addresses and phones too, as B155 pins
- The list's row, and a late line that names a job ("Couldn't assign Car key · #1042"): the list's own read decides
- The phone app; names of the customer or tech in the panel's Back link, which their own page reads

## Touches

`apps/web/src/features/jobs` (`components/JobDrawer.tsx`, `hooks/use-open-job.ts`, `api.ts`), `apps/web/src/features/calendar`
(`api.ts`, `components/JobSide.tsx`, `hooks/use-calendar-job.ts`), `apps/web/src/features/customers` (a test), `apps/web/AGENTS.md`, `supabase/migrations`, `supabase/tests`, `supabase/AGENTS.md`, `apps/api/src/modules/customers`
(tests only). Tables: none changed; reads `identity.memberships`, `identity.role_permissions`.
