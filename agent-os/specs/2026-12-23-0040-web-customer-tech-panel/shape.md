# Shape: customer and tech in the web side panel (B469)

The B469 part of `../2026-12-22-2300-web-side-panel/` (approved by Edan 2026-12-22); its rules hold
here. Pictures: `design/v4/side-panel/web-customer.png`, `web-team-member.png` (Figma 387:6005,
387:6611). No API, contract, table or migration change. Paths are under `apps/web/src/features/`.

## Where each value comes from

| Picture                                      | Route and field                                                                                     | Needs                                           |
| -------------------------------------------- | --------------------------------------------------------------------------------------------------- | ----------------------------------------------- |
| Customer name, phone, address                | `searchCustomers` row, or `getCustomer` for `?customer=` (`name`, `phone`, `lastAddress`)           | `customer.view`                                 |
| Spent with you, Jobs                         | `searchJobs` with `customerId`: `totals` of the shown business (`amountCents`, `jobs`), as today    | `job.view_all`                                  |
| Last job                                     | The first row of that answer (`start`): newest start first, the same job as `lastJob` in the list   | same                                            |
| The customer's jobs                          | Its `items`: type, number, date, tech, status, `amountCents` (done only)                            | same                                            |
| Tech name, phone, role, active, share        | `listMembers`; Business default from `getBusinessSplit`, as today                                   | `team.manage`                                   |
| Balance and who owes                         | `listBalances`: the tech's `balanceCents`. Below 0 the tech owes the business                       | `balance.view_all`; without it nothing is asked |
| Today: rows, their count, price of open jobs | `searchJobsTable` with `techIds: [tech]`, `from`, `to`: `items` (`quotedPriceCents`), `totals.jobs` | `job.view_all`; without it nothing is asked     |
| The opened job                               | Everything the job panel reads today                                                                | as today                                        |

- `from` and `to` are the business's midnights: `useBusinessDay` for the zone, `businessClock` and
  `businessTimeToUtc` from `@jovi/shared`. Never the browser's day. `limit` 25, the API's order kept
- A tech missing from `listBalances` has no entries (the route's rule), so $0.00. A failed read is never $0.00

## Customer panel: `customers/components/CustomerDrawer.tsx`, rewritten

`Drawer` from `@jovi/ui/web`, `modal={false}`, `subject` the customer's id.

- **Head**: eyebrow "Customer", the name (or "No name"), the phone, then Call, Text, and Map only with an address
- **Numbers**: Spent with you (green above $0), Jobs, Last job ("Today" or "Dec 19"). No job: no Last job
- **Details**: Address (left out when null) and Phone as a link
- **Jobs**, "Newest first": a button per job. Type over "1042 · Dec 17 · Dani Reyes"; amount over the
  status dot and word. No amount on an open job. "Show more jobs" and its error stay as they are
- **Footer**: "New job for Sarah" (no name: "New job for this customer"), icon `plus`, calls
  `useOpenNewJob()({ businessId, phone, name, address })`. Shown with `job.create` in this business
  and an opener that is not null. New job is modal, over the panel; closing it leaves the customer open
- Loading and failed jobs: a note in the body; head, Details and footer stay

## Tech panel: `team/components/MemberDrawer.tsx`, rewritten

`Drawer`, `modal={false}`, `subject` the user id. Order: Balance, Today, Tech share, Access, Erase.

- **Head**: eyebrow "Technician · active" (`roleName`; "turned off" when not active) with a dot, name, phone,
  Call and Text. No phone: no line and no links
- **Balance**: amount with no minus, and "Dani owes you", "You owe Dani" or "Nothing to settle".
  **Settle up** is a link to `moneySettleHref` (money's door): not at $0.00, only with
  `settlement.manage`, and only when Money shows this business
  (`viewAllBusiness(businesses, "balance.view_all") === businessId`). The link sends nothing by itself
- **Today**: "2 jobs" at the end of the title, rows as above but customer over "1042 · Lockout · 10:30 AM". No jobs: hidden
- **Tech share**: Business default, or "Only for Dani" with the stepper. Turned off: both are off
- **Footer** only after a change: "Share not saved yet", Cancel (back to the saved share), Save share.
  Changed from today: after a save the panel stays open with "Share saved"; the footer goes
- **Access**: Turn off or Turn back on, the same confirm. **Erase** stays for a turned off tech with `team.erase`
- `TurnOffDialog` and `EraseDialog` stay as they are, wrapped in `OverPanel` until B470. `PastMembers` uses
  `EraseDialog` too: put the wrapper in `MemberDrawer`, not in the dialog

## A job in the same panel

The job panel's hooks live inside `useJobs` today. They move, they are not copied:

| File                                 | Change                                                                                                                                                                                                                             |
| ------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `jobs/hooks/use-job-panel.ts` (new)  | `useJobPanel({ businessId, selectedId, listed, timeZone })`: everything in `use-jobs.ts` from `useJobDetail` to `useClosePhoto`, with `estimatesOf`, `canAssign`, `canCancel`, `userId`. `useJobs` calls it and spreads the answer |
| `jobs/components/JobPanel.tsx` (new) | `JobPanel`: `JobDrawer` plus the `EstimateCard` that `JobsWithDrill` makes today. Takes the view, `timeZone`, `back`, `returnTo`, `onClose`, `isFromCustomer`                                                                      |
| `jobs/components/JobDrawer.tsx`      | Passes `back` and `returnTo` to the looking `Drawer`. Rename the inner `JobPanel` to `OpenJobPanel`. Correction and Close the job keep their own Back, to the job                                                                  |
| `jobs/components/JobDetails.tsx`     | With `isFromCustomer`, no "Open Sarah" row: Back does that                                                                                                                                                                         |
| `jobs/index.ts`                      | Adds `useJobPanel`, `JobPanel`, `LateAssigns`. B504 (calendar) uses the same door                                                                                                                                                  |
| `jobs/pages/jobs-page.tsx`           | Uses them. Nothing changes on screen                                                                                                                                                                                               |

`customers` and `team` import `../../jobs`, `team` also `../../money`. No cycle: neither imports them back.

### Who holds what

- **Which customer**: `useUrlCustomer` in `customers/hooks/use-customers.ts`, as today
- **Which tech**: `openId` in `team/hooks/use-member.ts`, as today
- **Which job**: new state `openJobId: string | null` in the same two hooks, never in the URL. `listed` is
  found by that id in the lists on screen at each render, never a copy of the pressed row: `useOpenJob` trusts
  `listed` over the detail, so a copy would keep "Arrived" after a close. It holds the row once a list drops
  it, so both lists stay asked while the job is open. The hooks call `useJobPanel` always
  (with nulls when no job is open), so a late failure still finds its banner: `LateAssigns` on top of both pages
- **On screen**: a job open, `JobPanel`; else the customer or tech panel. Never both
- **Back**: clears only `openJobId`. Shown job pages, a typed share and the open row stay. Label: the name
- **X or Escape on the job**: closes everything, `?customer=` too
- **Another row, search, page, business or `?customer=`, or access lost (403, 404)**: `openJobId` is cleared too
- **Edit job and Resend** (old `Drawer`, until B470): open and close as they do on Jobs today

### Fresh after a change

- Job actions read `["jobs"]` again, so the lists here sit under it: `["jobs", "of-customer", businessId, customerId]`
  (was `["customers", "jobs", ...]`) and `["jobs", "of-tech-today", businessId, userId, from]`. `gcTime` 0
- Balance: `[...teamKey(businessId), "balances"]`, `staleTime` 0, asked while a tech is open
- Leaving a job (Back or X) reads `["customers"]` or `teamKey(businessId)` again: spent, last job, balance
- `new-job/hooks/use-new-job.ts`: `CHANGED_LISTS` gets `["customers"]`

### Focus

The panels are separate `Drawer`s, so what opened the first is gone when the job closes. The page keeps the
pressed row's element in a ref (on select, before any job opens) and passes `returnTo`. `returnTo` must answer null until
`onClose` ran, else swapping the panels moves the focus out to the row. Opened from the URL: null.

## Shared pieces

- `packages/ui/src/web/DrawerParts.tsx`, exported in `index.ts`, tested in `Drawer.test.tsx`, no new story:
  `DrawerStats` (label over value, side by side, optional green) and `DrawerOpenRow` (a button: title, line,
  amount, `Badge`, chevron; items of a list)
- `panelLinks` in `jobs/head.ts` and `Links` in `JobDrawer.tsx` move to `ui/ContactLinks.tsx`:
  `contactLinks({ phone, address })` and `ContactLinks`. Three panels use them. The words keep their keys
- Status word and dot of a row: `headStatus` from `jobs/table.ts`, through the jobs door. Amount of a Today row:
  the done amount, else the quote, else nothing
- Pages: the content goes in `<div className={open && DRAWER_ROOM} style={{ isolation: "isolate" }}>`, as `JobsPanel`
- Words in `i18n/en.ts`: `customers.drawer.*`, `team.member.*`. Drop the ones no longer used

## Existing tests that change

Only looks and the lines below; no rule is weakened. The panel is a `role="region"` from 1200 px and a
`role="dialog"` under it, so the `dialog()` helpers must find both (`test/jobs-page.fake.tsx` does).

| File                                                                            | Lines that change                                                                                                                                                                                                                          |
| ------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `customers/pages/customers-page.dom.test.tsx`                                   | Title and line (phone in the head, address in Details); "Total spent" card is "Spent with you"; row words (Water heater repair, job 1851); jobs failing; Esc or X and focus; `?customer=` ones only through the helper                     |
| `customers/removed-person.test.ts`                                              | `jobLine` words: number in, amount out                                                                                                                                                                                                     |
| `team/components/MemberDrawer.dom.test.tsx`                                     | Person card is the head; "Custom for" is "Only for"; "Save is off" is "no Save share"; a save keeps the panel open (was: closes); Access words; turned off: no Save. The fake API answers `listBalances`, `searchJobsTable`, `getCalendar` |
| `team/pages/team-page.dom.test.tsx`, `team/components/PastMembers.dom.test.tsx` | Only if their fake API meets a route it doesn't know                                                                                                                                                                                       |
| `jobs/panel.test.ts`                                                            | `panelLinks` import moves to `ui`                                                                                                                                                                                                          |
| Every other `jobs/*.dom.test.tsx`, `estimates/*`                                | Must pass unchanged: they guard the move to `use-job-panel.ts`                                                                                                                                                                             |

## Differences from the pictures

- "3 jobs since Dec 18" under the balance: no route sends it. Left out
- "Rekey, 2 locks": the list has only the type's name, so "Rekey"
- "Dani can log in and take jobs" shows only when `takesJobs`; else "Dani can log in"
- "Turning off logs Dani out everywhere": not so with another active business (`disableMember`), so
  "Once turned off, Dani can't log in here. Past jobs stay."
- A customer's job reads "Dec 22", also today, as the acceptance line says (the picture: "Today, 10:30 AM")
- The tables behind the panels (their columns, "Owes you") are B348
