# Shape: Web empty home for a new owner (B286)

Source: backlog row B286 (B275 spec `2026-12-19-0905-web-create-account`, Out of scope: "Empty
web home with one action, 'Create your first job'"; PR #470), product-spec F18 ("Goal: a new
owner sends the first job within 5 minutes ... empty home offers one action, 'Create your first
job'"), 6.5 ("one main action always available"). Design: Dashboard / Home / New owner
(`design/web/new-job-edit-money-fixes-erase-and-setup-web/dashboard-home-new-owner.png`, Figma
`223:12290`: "One action for a new business with no jobs. Goes to the New job drawer").

1. **When**: the dashboard (`/`, B100) would show its Empty frame (no job today, no tech holding
   cash) and the business has no job at all: `POST /v1/jobs/search` with only the dashboard's
   `businessId` and `limit` 1 answers no items (every status, no date filter)
2. **What**: in place of "No activity today", a card "No jobs yet", "Create your first job. Your
   jobs, money and team show up here once work starts." and one accent button "Create your first
   job" (no icon tile, as the design). The page header stays as it is today
3. **Button**: opens the same New job drawer as the sidebar's button. The shell owns the drawer;
   the dashboard can't import the shell (sideways), so `features/ui` gets a small context
   (`NewJobOpener`, `useOpenNewJob()`), provided by `AppShell` and read by the dashboard. No
   provider (node tests, outside the shell): no button
4. **Only with `job.create`** in the dashboard's business, and only when that business is the one
   the drawer uses (`firstBusinessWith(["job.create"])`). Else the usual Empty frame
5. **Fresh**: the jobs search is asked only while the board is empty, on the board's own poll
   (Realtime or 4 s), so a job made for another day ends the card on the next ask. A failed or
   pending search shows the usual Empty frame (never an error for this extra read; it is a hint)
6. **Logic** in `dashboard.ts` (`isNewOwnerHome` or similar, plain), the query in
   `hooks/use-dashboard.ts`, `DashboardPanel` gets a `newOwner` flag and `onCreateJob`. Words in
   `i18n/en.ts`; `EmptyState` gets an optional `icon` (the design draws none)

## Decisions (small, reversible, autopilot)

- **No API, contract or DB change**: `searchJobs` with `businessId` and `limit` 1 answers whether
  any job exists (the owner holds `job.view_all`, so it counts every job)
- **Empty board first**: the extra read runs only when the board is empty, so a busy business
  never pays for it
- **Fail to the old frame**: a failed search is not shown; the Empty frame is still true
- **Context, not a route**: the drawer is a drawer (Edan #183), not a URL, so the page asks the
  shell through `features/ui`

## Routes

None new. Uses `GET /v1/board`, `GET /v1/balances` (as today) and `POST /v1/jobs/search`.
