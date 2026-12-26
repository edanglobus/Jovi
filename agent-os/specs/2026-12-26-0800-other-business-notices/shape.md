# Shape: a notice of another business opens its job on the web (B708)

Source: v0-acceptance F17, "tapping it opens the job". B694 (#947) made the row of any job kind a link, but only
for the business Jobs shows. An owner of two businesses gets the notices of both in one bell, and half are dead.

## How the web picks its business today

There is no switch and nothing is kept: each page takes the first business, by id, where the person has the action it
needs (`viewAllBusiness`, `firstBusinessWith`). ADR 0010 (Edan): no business picker, the business comes from the
record. So a press does **not** switch the app. It opens that one job, by its own business, over the page as it is.

## The link

- `/jobs?job=<id>&business=<id>`: `jobHref(jobId, businessId?)`. `business` is there only when it isn't the one Jobs
  shows, so today's links stay the same. All of it is in the address: a new tab, a reload and Back work
- `rowHref`: a `jobId`, a `jobTitle` (and `addedJob` for `job_added`), as in B694, and the person has `job.view_all`
  in the notice's business. The job's panel needs that action, so a tech's row in B stays plain
- `linkedJob` reads both. A `business` that is no UUID: the whole link is dropped, as any bad search

## The Jobs page

- The list, filters, sidebar and New job stay on business A. Only the panel is B's: its reads, its buttons (the
  person's actions in B) and every write send B. Nothing of B enters A's list or counts
- Its words are in B's time zone (`useBusinessDay(B)`): the panel waits for it. Zone, job or row not read: "This job
  didn't open" with Try again (`LinkedJobBanner`)
- It opens whatever A's list does: also while that loads or fails, and when A has no job at all (`NoJobsYet`
  returns before the panel today)
- One panel at a time. Closing it, picking a row or a filter goes to `/jobs`, as for any linked job
- **Two `useJobPanel`**, one for A and one for B, never one whose business changes: `useLateFailures` drops its lines
  when the business does, so a save in B that fails after its panel closed would say nothing. B's keeps its business
  after closing; with no job open it asks nothing. `LateAssigns` shows both
- The line under the panel's title starts with B's name ("Bell Locks · Rekey · Today, 3:00 PM"), from
  `myBusinessesQuery`; not read: no name

## Ways out of the panel

- **Estimate and Invoice** pages also take the first business, so their links from this panel would say "no job".
  `estimateHref` and `invoiceHref` get the same `business`, and both pages use it. One the person has no
  `job.close` in: the page's own "no access", never A instead. Autopilot default: the same for a `business` that is
  no UUID
- **Customer**: Customers shows only its own business, so this panel has no "Open <name>" link (`isFromCustomer`
  does this already); the name is the title

## Unsaved work

- A form in a panel (Edit, Close, Correct, Resend) and New job dim the page: the bell can't be pressed under them
- Text not saved on an Estimate or Invoice page: `useLeaveCheck` asks first, also for this link
- A tech share being changed (not dimmed) is dropped, as when another job of A is picked today

## A business the person no longer runs

- The API leaves its notices out of the list, so there is no row
- Left after the list was read, or an old link: the API refuses, "This job didn't open". The app never falls back to A
- Left while the panel is open: what was read goes, as in A (`useWasRefused`)

## Defaults (autopilot)

Autopilot default (Edan can change): the app stays on A after the panel closes; the business's name shows in the panel.
With three businesses, a call in B that fails after a job of C was opened has no banner: one other business is held.

## Out of scope

- A business switch or a list of both businesses on the web (ADR 0010's one list): needs its own row and a design
- `/customers` for another business; `/money`, `/team` and Today of another business
- Notices with no job; the phone; new words
- The "Jobs" crumb on B's Estimate and Invoice pages goes to plain `/jobs`, A's list, as after closing B's panel

## Touches

`apps/web/src/features/notifications`, `jobs`, `ui`, `estimates`, `invoices`, `shell` (tests only), `apps/web/AGENTS.md`.
No API, contract or table. First load (`rowHref`, `jobHref`, the route's search check): at most 200 bytes more.
