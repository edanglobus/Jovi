# Shape: Web member actions (B245, W7 second slice)

## Scope

The owner opens a tech on the web Team page and changes them: tech share (business default or a
custom whole percent 0-100), turn off (with a confirm that lists their open jobs) and turn back
on. Sources: product spec 8.6 ("Manage techs and split percents": owner; disabling keeps
history), F18, v0-acceptance F4 (whole percents 0-100) and Security (a disabled tech is blocked
at once), Edan's answers on issue #351 (2026-12-18: keep `jovi://` invite links; member actions
wait for a design) and the approved design
`design/web/new-team-actions-job-money-insights-and-log-in-web/` (approved 2026-12-18): Member
drawer Turned on `211:9804`, Turn off tech Confirm `211:10024`, Member drawer Turned off
`211:10261`.

Web only. No API, contract or database change: every call below is served.

## Routes used (no change)

| Route                                  | Use                                                                                     |
| -------------------------------------- | --------------------------------------------------------------------------------------- |
| `GET /v1/members` (B114)               | Drawer data: name, phone, role, active, `techPercent`, `percentInUse`, `openJobs`       |
| `POST /v1/members/percent` (B110)      | Save: `techPercent` a whole 0-100, or null to follow the default                        |
| `POST /v1/members/disable` (B29, B117) | Turn off                                                                                |
| `POST /v1/members/enable` (B111)       | Turn back on                                                                            |
| `POST /v1/jobs/search` (B101)          | The confirm's open jobs: `techIds` [the tech], `statuses` accepted, on the way, arrived |
| `GET /v1/calendar` (`useBusinessDay`)  | Business time zone for the open jobs' times, only while the confirm is open             |

## Drawer (on the existing `Drawer`)

- A click or Enter on a member row that does not manage the business opens the drawer. Rows of
  those who manage and invite rows stay read only (no action for them in the design)
- Title: the name (phone when none). Person card: "Person", the role name, the phone
- Tech share card: "Tech share", "Jobs closed from now on use it. Closed jobs keep their split."
  (the design's "New jobs use it" is not what the API does: the percent counts at close, B110).
  Two radio choices: "Business default" with the default percent under it, and "Custom for
  <name>", "Whole percents, 0 to 100", a minus button, the percent, a plus button (steps of 1,
  never below 0 or above 100). The default percent is the `percentInUse` of any member who
  follows the default (no route reads the business default, B103 shape); none: no number
- Access card, turned on: "Turned on", "<name> gets offers and can log in to this business.",
  "Turn off <name>" (danger look)
- Access card, turned off: "Turned off", a warning line "<name> can't log in here or get
  offers. Past jobs and money stay.", "Turn <name> back on" (accent). The share card shows but
  its choices and Save are off (the API refuses a disabled member's percent)
- Footer: Close, Save. Save is off until the share changed, and while saving. Saved: the team is
  read again and the drawer closes
- The drawer reads the member from the team list by id, so it shows the list's latest answer

## Turn off confirm (on the existing `Dialog`, `alertdialog`)

- "Turn off <name>?", "<name> can't log in to this business or get offers. Past jobs and money
  stay. You can turn <name> back on later."
- With `openJobs` above 0: a box headed "<name> still holds <n> open jobs" and one line per job,
  "#10047 · AC service call · Dec 18, 4:30 PM" (business time zone). The design's "go back to
  Unassigned" is not what the API does (disable keeps jobs, B29): a question for Edan
- Buttons: "Keep <name> on" first (safe), "Turn off" (danger)
- Turn off sends once; while sending both are off. Done: the confirm closes, the team is read
  again, the drawer shows Turned off. Turn back on sends without a confirm (design)

## Errors

- 409 `protected_member`: "This person can't be turned off." in place
- 403 / 404 of any action: hide the team until Try again (B103 rule)
- No answer: "Check your connection and try again."; anything else: "That didn't save. Try again."

## Web layout (`apps/web/src/features/team`)

- `member.ts`: plain logic, node tests: the drawer's view of a member, the share choice and its
  steps, the save body, the default percent, open job lines, action error text
- `api.ts`: `setPercent`, `turnOff`, `turnOn`, `readOpenJobs`
- `hooks/use-member.ts`: the open member id, share choice, the three mutations, the confirm
- `components/MemberDrawer.tsx`, `TurnOffDialog.tsx`; `TeamTable` gets `onSelect` for tech rows
- `features/ui/Button.tsx`: a `danger` variant (soft red, design)
- Every word through `t()` with `team.member.*` keys

## Touches

- Folders: `apps/web/src/features/team`, `apps/web/src/features/ui` (Button `danger`),
  `apps/web/src/i18n` (team keys only), `apps/web/AGENTS.md`
- Tables: none. Contract: none
