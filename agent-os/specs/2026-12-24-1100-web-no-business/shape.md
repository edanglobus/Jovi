# Shape: the web after a refusal (B566)

A person removed from their only business gets 403 `no_business`. Many web lists of codes know only `not_found` and
`permission_denied`. And a refusal hides rows only until the next error: TanStack Query keeps the last data under an
error, so after a 403 a 500 shows the names again. Approved sources: `2026-12-23-1930-web-invoice-screens` (#842: a
refusal drops what was held) and `2026-12-23-0015-web-held-refused-token`. No API, contract, table, permission, look
or new word, but one line (Mark paid, below).

## The rule, in one place

`apps/web/src/query-client.ts`, `createQueryClient()`, used by `session-end.tsx` for the page's client and each new one:

- **A refused read loses its data.** `QueryCache.onError`: when `isGoneCode(codeOf(error))`,
  `query.setState({ data: undefined, dataUpdatedAt: 0 })`. The error stays, so the page says what it
  says today. Tried on 5.108 without React: a 500 after it has no data, for a list by pages too. Both changes come in
  one tick, so no render should fall between them: the page tests must check it
- **A refused read is asked once.** Default `retry`: 3 more tries as now, none for a gone code. Today the held rows stay
  about 7 s more. A query's own `retry` still wins

Only that read is dropped. `not_found` may be one job, so it must not empty the jobs list; every read on screen gets its
own refusal. Insights is stricter (#895) and keeps its own rule: there a refusal is an answer, never an error.

| Other way                        | Why not                                                                         |
| -------------------------------- | ------------------------------------------------------------------------------- |
| `orRefused` in each read         | About 30 reads and every place that uses their data; the next read is forgotten |
| Clear the whole client on a gone | A job that is gone would empty every page; setup keeps typed text in the client |

## What the client can't reach

React state and `placeholderData` keep their own copies. `useWasRefused(query, of)` in `features/ui`: true from a refused
read until the next good one (placeholder data is not a good one); another `of` (business, job) starts clean.

After the drop a new try has status `pending`, not `error`: a page that was refused says loading while it asks again. So a
place that hides a copy "while refused" must use this hook, not the error.

Jobs and Customers wait for the business day, so a refused day turns their own read off before its refusal is seen:
there the day's refusal counts as the list's (`withDay`).

| Copy                                               | Today                                               | New                                                      |
| -------------------------------------------------- | --------------------------------------------------- | -------------------------------------------------------- |
| `use-jobs-pages.ts` placeholder rows, `held`       | The last filter's rows show again on the next ask   | None while refused; `held` is dropped                    |
| `use-customers.ts` placeholder rows, open customer | The same; the open customer waits in state          | None while refused; the open customer is dropped         |
| `use-open-job.ts` held row                         | Name hidden only while the detail's error is a gone | Hidden until the job is read again                       |
| `use-jobs.ts` open job                             | Hidden on `error` only                              | The panel gets no job while the list is refused          |
| `use-correction.ts`, `use-accept.ts` placeholder   | The last split shows while the next loads           | None while refused                                       |
| Calendar's Assign panel                            | Stays open with customer and address                | Closes when the calendar is refused (`assign.onReplace`) |
| Team's invite panel (`use-team-invites.ts`)        | Stays open with name and phone                      | Closes when a team read is refused                       |
| Team's erase check (`use-past-members.ts`)         | Opens again by itself once Team is back             | Closes when a team read is refused                       |
| Mark paid's check (`use-mark-paid.ts`)             | Stays open with the invoice's number and total      | Closes when Jobs is refused                              |
| Today's Assign (`AssignJob.tsx`)                   | Stays open with customer and address                | Closes when its calendar is refused                      |
| Close the job (`use-close-job.ts`)                 | Keeps the tech's name, the quote and the split      | Hidden while refused; what the person typed stays        |
| Queued export (`use-export.ts`)                    | "Building", asked every 10 s for good               | "Export didn't finish", not asked again                  |
| `use-team.ts` `onLost`                             | Hides; Try again while offline shows the held team  | Also `resetQueries` of the team's key                    |

A payment on its way as Mark paid's check closes: a 500 or no answer says "Couldn't tell if it was marked paid. Check the
invoice." on the page, as it may have landed.

## Reads: every place that checks codes by hand

`heldState(query)` in `features/ui/page-state.ts` is the one "gone: error, failed with data: stale, else `pageState`".

| Place                                                                | Today                                                 | New                                         |
| -------------------------------------------------------------------- | ----------------------------------------------------- | ------------------------------------------- |
| `jobs.ts:253`, `calendar.ts:151`, `customers.ts:192`, `money.ts:216` | `no_business` keeps the rows under "Couldn't refresh" | `heldState`; own lists go                   |
| `calendar.ts` `refreshEvery`                                         | `no_business` is asked every 15 s                     | Stops, as a 403 does (`isGoneCode`)         |
| `use-customers.ts` jobs and one customer                             | `no_business` keeps them                              | `isGoneCode`; `gone` stays `not_found` only |
| `use-money.ts` lines, settlement, history                            | Any refusal keeps the amounts                         | Dropped by the client                       |
| `use-questions.ts`                                                   | A refused next page keeps the asks                    | Dropped by the client                       |
| `use-job-detail.ts`                                                  | Right, until a 500                                    | Dropped by the client                       |
| `notifications.ts:48` export row                                     | `no_business` says "Couldn't get the file", Download  | "This file is no longer available"          |
| Notifications list                                                   | Any error hides it                                    | Also dropped by the client                  |
| `team.ts:153`                                                        | Right (`isRefused` or `not_found`)                    | `isGoneCode`; `lost` is `permission_denied` |
| `estimates/api.ts`, `invoices/api.ts`                                | Right: a refusal is the answer null                   | No change; tests guard it                   |
| Estimate's and invoice's customer email, older versions              | Kept under an error                                   | Dropped by the client                       |
| `business-day.ts` (zone, tech names)                                 | Kept under an error                                   | Dropped by the client: the page's error     |

Money's Try again asks for the balances and the day together when both failed, or it takes two presses.

## Writes: a refused one reads again

A write keeps its own words. What it must do: read again what is on screen, so a refused read drops it.

| Place                                   | Today                                                 | New                                                               |
| --------------------------------------- | ----------------------------------------------------- | ----------------------------------------------------------------- |
| `ui/assign.ts:179` `assignErrorReason`  | `no_business`: "Something went wrong. Pick a tech..." | "This job is no longer there." (404 and 403 as now)               |
| `offers.ts:107` `lateSendFailure`       | `no_business`: the other words                        | The gone words                                                    |
| `offers.ts:96` `sendOutcome`            | Any gone code: "Couldn't send the job"                | The gone words                                                    |
| `offers.ts:134` `lateResendReason`      | Right                                                 | `isGoneCode`, same words                                          |
| `cancel.ts:78` `cancelFailure`          | `no_business`: failed, Try again, nothing read        | As `permission_denied`: "You can't cancel jobs in this business." |
| `cancel.ts:72`, `:90`, `:92`            | Right                                                 | No change: 404 and 403 have their own words                       |
| `share.ts:51` `shareFailure`            | 403s: "Try again", nothing read                       | Any gone code ends the change: "This job is no longer available." |
| `close.ts:255`, `:274`                  | `no_business`: Try again; 403s read nothing           | "You can't close this job.", no Try again, reads again            |
| `close.ts:299`, `use-close-job.ts:210`  | 404: the job moved on, its own words                  | No change: it may be a job given to someone else                  |
| `edit.ts:261` `editAnswer`              | 403s: "Couldn't save the changes. Try again."         | "You can't edit jobs in this business.", reads again; 404 as now  |
| `correction.ts:30`                      | Words right; reads nothing                            | Same words; the job panel and Money read again                    |
| `use-settle.ts`                         | Reads Money again                                     | No change                                                         |
| `use-member.ts`, `use-past-members.ts`  | Right: `onLost`                                       | `onLost` drops too (above)                                        |
| `use-invite.ts:210`                     | Right: `onLost`; a 404 on a send again is the invite  | No change                                                         |
| `use-estimate-editor.ts`, `invoices.ts` | Right: forget or refuse, then read again              | No change; a test guards `no_business`                            |
| Notifications' Download                 | Keeps the row's Download                              | A gone code reads the row's export again                          |

`forbidden` goes from `close.ts`: the API never sends it.

## Keep in mind

- Tests make their own `QueryClient`. A test of the rule uses `createQueryClient()`; fakes answer 403 as
  `permission_denied` or `no_business`, never `forbidden`
- Settings, setup and New job get the client's rule with no change of their own. Their tests must stay green
- `getCustomer` and Get started keep their own `retry`

## Left for a follow-up

Done here once they merged: `features/dashboard` (#903) uses `isGoneCode` and `heldState`, so its poll stops on `no_business`
too (`use-assigning.ts` closes when the board goes); `features/insights` (#895) has no own list and keeps its rule, tested on
the page's client.

- `features/settings`: the job type panel (`use-job-type-panel.ts`) keeps a name, price and share in state after a refusal
- `features/new-job`: the phone lookup's name and address are copied into the draft and `sessionStorage`. Clearing only what
  the API filled needs the draft to remember it, also after a reload: a change of the saved draft's shape
- `features/jobs`: a close that went through while the job was refused doesn't say so (`JobDrawer.tsx`, `use-close-job.ts` `landed`)
- `features/team`: an erase that fails after Team is refused says nothing (`use-past-members.ts`)

## Touches

`apps/web/src/query-client.ts`, `apps/web/src/session-end.tsx`, `apps/web/src/features/` `jobs`, `money`, `calendar`,
`customers`, `notifications`, `team`, `ui`, `dashboard`, tests in `estimates`, `invoices` and `insights`, `apps/web/test`, `apps/web/AGENTS.md`.
No DB tables.
