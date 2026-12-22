# Shape: Get started card, web and phone (B330)

The owner's first-run checklist on Today. The API (B329, `../2026-12-22-1329-get-started/`) decides
the steps and whether the card shows (`show`); the screens only draw it. No new route, contract,
table or permission.

Source: backlog B330 and roadmap "Release basics" (Edan 2026-12-22), product-spec F18. Pictures:
`design/v4/v0-release/web-today-get-started.png` (308:3031), `phone-get-started.png` (294:732).

## Calls (both exist, `packages/shared/src/contract/analytics.ts`)

- `getGetStarted`: `GET /v1/get-started?businessId=`, `business.manage`
- `hideGetStarted`: `POST /v1/get-started/hide` `{ businessId }`, `business.manage`, safe to repeat
- Both answer `{ steps: [{ key, done }] x5, doneCount, allDone, hidden, show }`

## The card

"Get started", "2 of 5 done · about 5 minutes" (web adds ". Finish these and Jovi runs your day."),
a progress bar, the 5 steps in the API's order, and Hide (web) or an X named "Hide get started" (phone).

| Step                  | Web title, line                                           | Phone title                    | Web opens                                       | Phone opens                | Needs (display only)                   |
| --------------------- | --------------------------------------------------------- | ------------------------------ | ----------------------------------------------- | -------------------------- | -------------------------------------- |
| `job_types_and_split` | Job types and split, "Check prices and each tech's share" | Check your job types and split | `/setup/job-types?businessId=<id>`              | `/job-types/<id>`          | `business.manage`; phone `team.manage` |
| `invite_tech`         | Invite a tech, "Send a join link from your phone"         | Invite your first tech         | `/setup/invite?businessId=<id>`                 | `/team/invite/<id>`        | `team.manage`                          |
| `create_job`          | Create a job, "Add the next customer call"                | Create your first job          | the New job drawer, when it opens this business | `/new-job?businessId=<id>` | `job.create`                           |
| `close_job`           | Close a job, "Amount, parts and who was paid"             | Close your first job           | `/jobs`                                         | Jobs tab                   | `job.view_all`                         |
| `settle_up`           | Settle up, "Pay out or collect each week"                 | Settle up with a tech          | `/money`, when Money shows this business        | Money tab                  | `balance.view_all`                     |

- **Next step** = the first one not done that this person can open: it has the Start button. Later open steps open too (web:
  the title is a link; phone: the row, with a chevron). Done steps open nothing
- **Done**: web grey tile, check, "Done"; phone grey, check, struck through

## Decisions (autopilot, small and reversible)

- **Where**: web above the day's numbers (and above the empty home); phone above each business's board
  in List view, one card per business, as the boards are (ADR 0010). Not in Calendar view
- **Own read, own files**: the card has its own query beside the board's. Today never waits for it: while it
  loads, or when its first read fails, nothing shows in its place. It also shows only with a
  board on the web, so the page's own loading and error states stay as they are
- **Web key** `["dashboard", "get-started", businessId]`: a job change (Realtime) and a created job already
  read every `["dashboard"]` query again. Else every 60 s while the tab is visible, not the board's
  4 s: steps change a few times in all. Other steps are done on other pages, so coming back reads again
- **Phone**: read when Today gets the focus or the app comes back to the front, and every 60 s while in front
- **It stops asking** when `show` is false (a done step never goes back and Hide is kept, #625) and
  after a 403 or 404. A new visit asks once: a visit lasts until the card unmounts or the business changes
  (leaving Today on the web; the phone keeps Today mounted between tabs)
- **Start skips a step the person can't open** and goes to the next one they can, so there is always a way on
- **Hide waits for the answer**, then the card goes. No confirm, as drawn. A read already on its way is
  canceled first, so it can't bring the card back. A failure keeps the card with one line and Hide on.
  Offline it fails at once and is not kept to send later (web: a mutation with `networkMode: "always"`;
  phone: `hideFlow`, a plain call like `cancelFlow`)
- **"about 5 minutes"** goes once a job is created: F18's 5 minutes end at the first job; a close and a
  settle-up take days
- **A step the person or the page can't open** shows without a button or link; never another business's page
- **New owner home (B286)** on the web, under the card: the pictured "Nothing scheduled today", "New jobs show up here
  with the tech and time.", New job; the header line ends "Let's set up your business." With no card
  the page stays as it is now. The phone's empty board stays until B352
- **Greeting without a name**, as B346 (issue 641)
- **Web close step opens Jobs**: the web can't close a job for a tech (open question of B346)

## Code

- `packages/shared/src/get-started.ts`: `getStartedNext(steps, canOpen)` (key or null) and `showsMinutes(steps)`,
  used by both apps. Words stay in each app's `i18n`
- `packages/ui`: `ProgressBar` (`label`, `value`, `max`) and the step, `StepTile` (web) and `StepRow` (phone),
  with stories: apps can't use classes. Icon `circle-check` in the name map.
  `IconButton` gets the `bare` look (no box) and `busy` for the phone's X
- `apps/web/src/features/dashboard`: `get-started.ts` (words, links), `hooks/use-get-started.ts`,
  `components/GetStartedCard.tsx`; `dashboard-page.tsx` only mounts it
- `apps/mobile/src/features/board`: the same three files; `OwnerBoards.tsx` only mounts it, so B352 can
  move it as it is
- Setup paths: `dashboard` may not import `setup` internals; use its door if that makes no cycle
  (`pnpm boundaries`), else the plain path with a test that the router knows it

## Touches

`apps/web/src/features/dashboard`, `apps/web/src/i18n/en.ts`, `apps/web/AGENTS.md`,
`apps/mobile/src/features/board`, `apps/mobile/src/i18n/en.ts`, `packages/shared/src/get-started.ts`
(and its door), `packages/ui/src` (web, components, icons), `packages/ui/visual`, `packages/ui/AGENTS.md`.
No table. PR 710 also names `packages/ui` (web components): only new files here, plus door lines.

## Out of scope: Continue with no change

Job types and split counts only after a save (#625). An owner who likes the defaults and presses
Continue saves nothing, so the step stays open until Hide. Counting it is an API change: its own backlog row.
