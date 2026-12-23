# Shape: web Today to v4 (B346)

Source, already approved: `../2026-12-22-0900-ux-review/` (change 8 and "Rules for the build"),
picture `design/v4/ux-review/web-today.png` (Figma 334:3648). Data: `GET /v1/board`
(`../2026-12-22-1807-today-api/`). No new route, contract, table or permission.

## The page, top to bottom

1. **Header**: greeting, then "Tuesday, December 22. Here is your day."
2. **The day in one line**, one card: Jobs today, Booked, Collected, Techs owe you
3. **Needs you** and **Your techs**, side by side; one under the other when narrow
4. **Today's schedule**, with "Open calendar" to `/calendar`

## Needs you: what each button does

The API gives the rows and their order; the page never sorts or drops one.

| Reason       | Title, then line                                                          | Button                                                                                        |
| ------------ | ------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| `late`       | "James Carter · Rekey", "Mike is 41 min late"                             | Call Mike: `tel:` link. No phone, no button                                                   |
| `no_tech`    | "Kevin Brooks · Car key", "3:00 PM · no tech yet"                         | Assign: the calendar's Assign drawer, opened on Today (its Tech busy check too). `job.assign` |
| `not_closed` | "2 jobs not closed", "From yesterday · Mike"                              | Review: link to `/jobs`                                                                       |
| `question`   | "Dani has a question", "Sarah Miller · Lockout"                           | Review: `/money?questions=open`, the questions drawer that exists                             |
| `balance`    | "Dani owes $310.00" or "You owe Dani $310.00", "6 jobs since Fri, Dec 18" | Settle up: `/money?settle=<techId>`, the confirm step that exists. `settlement.manage`        |

## Decisions (autopilot, small and reversible)

- **Greeting has no name**: no API gives a person's own name (issue 641), and a username is not
  one. "Good morning" before 12:00, "Good afternoon" before 17:00, then "Good evening", by the
  business's clock. Until the board is read (loading, error) the title is "Today".
  Since B483 (`../2026-12-23-0042-login-person-name/`) the API gives the name and the greeting adds the
  first one ("Good morning, Avi"); the clock rule is the same
- **Assign reuses, not copies**: `features/calendar` exports its drawer through its door. Today reads
  the calendar of the job's own day (its time, else when it was made) for the drawer's `CalendarJob`,
  so a job of another day opens too. A saved assign reads Today again at once
- **`/jobs` for not closed**: no URL opens one job, and the row can be many jobs. B345 puts Needs
  you first there. The jobs folder belongs to PR 683, so nothing changes in it here
- **Money opens by URL**: two search values on the `/money` route, as `/customers?customer=` does
  (B255). They only open what a click there opens; nothing is sent. They wait for Money's fresh read,
  never the held one. The link also carries `business=<id>`; Money showing another one opens nothing.
  Closing drops them. Links show
  only when Money's business (first with `balance.view_all`) is the one Today shows
- **Schedule** is `getCalendar` for the board's day (as B375 decided), joined by job id with the
  board for the customer's name and the done amount. An open job shows its quoted price; none set, no price.
  Rows stay read only, as today. This read replaces the old `/v1/balances` one: still two reads
- Status words as in the picture: Needs a tech (new, offered), Scheduled (accepted), In progress
  (on the way, arrived), Done
- **Kept from today's page**: urgent and "offered to 2 techs" stay, as words in the `no_tech` line
- Your techs words follow the phone picture: "At", "On the way to", "Due at", "Free until", "Free now";
  a tech who is off reads "Not taking jobs"
- **Empty**: the first job state (B286) stays. The other empty frame ("No activity today") goes: a quiet
  day still shows who is free, with one calm line in each empty card
- New job stays in the shell's toolbar (B344)
- **Look**: apps can't use classes, so new pieces go in `packages/ui/src/web/`, each with a story:
  `StatStrip` (label, value, line), `GroupCard` (16 px heading on a `gray/100` band, action, rows),
  `ListRow` (time and colored bar or avatar, title, line with tone, end), `ButtonLink` (Button's look on an `<a>`,
  `render` for the router's link, as `NavItem`). `Badge`, `Avatar`, `Button` as they are

## Permissions

`job.view_all`, as today; the API decides what is null or missing (phones, balances, questions).
The page hides Assign without `job.assign` and Settle up without `settlement.manage` (display only).

## Questions for Edan (`needs-edan`, out of scope)

- Today / Week / Month switch in the picture: `GET /v1/board` answers today only. What should Week and
  Month show, when Calendar has the week and Insights the month? Until then: no switch
- Jobs not closed: the web can't close a job for a tech. Should Review let the owner close it there?
  Until then it opens Jobs

## Out of scope

- v0-acceptance F7's Closed list: jobs canceled today, and jobs of another day closed today, have no
  row on web Today, by the approved picture. They stay on Jobs
- A job of today closed on an earlier day shows no amount: the board carries only today's closed jobs
- The list in `acceptance.md`

## Touches

`apps/web/src/features/dashboard`, `apps/web/src/features/calendar` (door, assign hook),
`apps/web/src/features/money` (read the URL), `apps/web/src/routes/money.tsx`, `apps/web/src/i18n/en.ts`,
`packages/ui/src/web` (four new pieces, door lines), `packages/ui/visual` pictures, `apps/web/AGENTS.md`.
`tel:` uses `callUrl` from `@jovi/shared` (PR 683 moves it there): merge `pre-develop` in first.
