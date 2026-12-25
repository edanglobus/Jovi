# Shape: late web refusals (B587, B598 web part, B516)

Three small rows about the web Jobs feature, in one PR. Approved sources: `../2026-12-24-0140-web-panel-checks/`
(B550: an edit refused late, and B516), `../2026-12-18-2041-web-cancel-reason/` (what a cancel's answers mean),
`../2026-12-20-2033-resend-pick-techs/` (the same for Resend), `../2026-12-24-0141-unpaid-in-job-lists/` (the Mark
paid line). No new route, contract, table, permission or look.

## B587: a cancel or a Resend refused late

Today `useCancel` and `useResend` say a failure only in their own check or list. Once it closed, the owner thinks
the job is canceled or sent. "Late" means the answer comes after its own check or list went: the panel closed or
moved to another job, Keep job or Cancel was pressed, or it was opened again since.

As an edit does: `useLateSaves` in both hooks, with the job's title kept when it was sent. Their `late` joins the
list in `use-job-panel.ts`, so Jobs, Calendar, Customers and Team show it with no change of their own.
`PanelBanners` shows the `notice` when the job itself is open.

Titles: "Couldn't cancel AC service call · #1042" and "Couldn't resend AC service call · #1042" (its own number).

| Cancel's answer                    | Words                                                         |
| ---------------------------------- | ------------------------------------------------------------- |
| `not_found`                        | This job is no longer available. (as now)                     |
| `illegal_status_change`            | This job is already done, so it can't be canceled. (as now)   |
| `permission_denied`, `no_business` | You can't cancel jobs in this business. (as now)              |
| no answer (`service_unavailable`)  | No answer came back. Open the job to see if it was canceled.  |
| `internal_error`                   | Something went wrong. Open the job to see if it was canceled. |
| anything else                      | Something went wrong. Open the job to cancel it again.        |

| Resend's answer                                 | Words                                                               |
| ----------------------------------------------- | ------------------------------------------------------------------- |
| `no_techs`                                      | No one else can take it right now (as now)                          |
| `job_not_open`                                  | This job was already taken (as now)                                 |
| `validation_failed` that names a tech           | A tech you picked can't get offers now. Open the job to pick again. |
| `not_found`, `permission_denied`, `no_business` | This job is no longer there. (as a late send)                       |
| no answer (`service_unavailable`)               | No answer came back. Open the job to see if it was sent.            |
| `internal_error`                                | Something went wrong. Open the job to see if it was sent.           |
| anything else                                   | Something went wrong. Open the job to resend it.                    |

A late Resend that worked says "Offer sent again" (`jobs.resend.lateSent`) when its job is open.

With Resend to open again on that job, no answer and `internal_error` show in the list too, above the techs, with
the same words: the next send is a second push. The other refusals wait on the job, behind the list.

New words: `jobs.cancel.lateFailed`, `lateNoAnswer`, `lateMaybe`, `lateOther`; `jobs.resend.lateFailed`, `lateTech`,
`lateNoAnswer`, `lateMaybe`, `lateOther`. The rest are the keys of today.

Two faults in the same lines, fixed with it:

- `useCancel` closes whatever check is open when an answer comes, also another job's with a typed reason
- `useResend` drops every answer when another job, or none, is open: a send that worked doesn't read the jobs again

## B598, web part: the Mark paid line

`JobsOfBusiness` in `jobs-page.tsx` wraps the list's changes in `forgetThen`, so what was said about the list before
goes. `onSearch` and `onDropDrill` (the × of the chip from Insights) are not wrapped yet. Both kinds of line go: marked paid and
refused. The phone's part of B598 is not here.

## B516: the slow tests

The loop of two that #870 left open (`close-job-stays`, "Given such a try, when ...") is two tests since #870. It is not
the slowest any more. All `close-job*` files, once alone and once with 12 busy processes on 4 cores:

| Test (`apps/web/src/features/jobs/`)                  | Alone      | Busy         | Flows |
| ----------------------------------------------------- | ---------- | ------------ | ----- |
| `close-job-send`: any failed close                    | 0.5 s      | 2.5 s        | 3     |
| `close-job-stays`: Close anyway on its way, fails     | 0.4 s      | 2.2 s        | 2     |
| `close-job-photo`: the finish gets no answer or a 5xx | 0.6 s      | 2.0 s        | 2     |
| The two tests of #870's loop                          | 0.2 s each | 1.0 to 1.2 s | 1     |

The first three open the page again for each case. Each case becomes a test of its own, with every check it has
now. No timeout is raised, no check goes. The 4 s of the backlog row was not seen again here.

"None over half of what its loop took" (#870) can't hold for two cases, so this spec doesn't ask it. The build notes
the times after, measured the same way.

After (the old and the new files run one after the other). Other work ran on the same 4 cores, so both are slower
than the table above: compare the two columns, not the tables.

| Test                      | Old, alone | New, each alone | Old, busy         | New, each busy |
| ------------------------- | ---------- | --------------- | ----------------- | -------------- |
| Any failed close          | 1.4 s      | 0.5 to 0.6 s    | 5.5 s (timed out) | 3.1 to 4.4 s   |
| Close anyway on its way   | 0.6 s      | 0.4 s           | 5.1 s (timed out) | 3.0 to 3.3 s   |
| The finish gets no answer | 1.7 s      | 0.7 s           | 5.2 s (timed out) | 2.2 to 2.6 s   |

The three are split and none of their cases failed. In that load other `close-job*` tests still failed: 13 in that
run (reasons not kept) and 2 in a second, lighter one, both at the 5 s limit. Those 2 also hold more than one case ("403 or 404" of the open
job's details, "the new tech has no name"). They are not in this spec.

## Decisions (Autopilot default, Edan can change)

- **The new words** in the tables. A try that may have worked says to look first: a second Resend is a second push
- **A late Resend has no Try again on the page**, as an edit has none: opening the job shows who was asked
- **A late cancel that worked says nothing on the page**, as an edit. With its job open the panel says "Job canceled."
- **A late one that worked closes a check or list open again on the same job**: left open, a second press would push the
  offer twice. Another job's stays
- **One call per job at a time**, as a send and a close: one with no answer must not turn off another job's button
- **The Mark paid line goes at the first key** of a search, not when the list answers

## Keep in mind

- A cancel answered while its own check is open does what it does today. So does a Resend in its own list
- The same check opened again is a new one: count the openings, as `useEditJob`'s `visit` does; the job's id is not enough
- The calls are one per job at a time (`useOnePerJob`)
- PR #897 changes `features/calendar`, #895 `features/customers`: tests of those pages go in `features/jobs`, as
  `late-edit-people.dom.test.tsx` does

## Not in this spec

- The one-per-job keys (`useOnePerJob`) live in the hook of the page: going to another page while a call is on its
  way loses them, so the same job can be sent again there
- An API call has no timeout, and offline a mutation waits: the button stays off until an answer comes

## Touches

`apps/web/src/features/jobs`, `apps/web/src/i18n/en.ts` (own keys), `apps/web/test`, `apps/web/AGENTS.md`. No DB tables.
