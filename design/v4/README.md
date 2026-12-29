# Design v4 (new look, 2026-12-22)

**Start with `servlex-look/`**: the look approved on 2026-12-28 for the whole app, about 230 screens. It wins over every other folder.

`app-2026-12-28/` has the 78 main screens as the app looks today. Use it to fix a page that is not rebuilt yet.

The new look for web and phone (ADR 0022), Ledger v4.4. Figma page "08 New look · v4" in file
https://www.figma.com/design/Zn91RbDfi7swH1Nbhb93Hk . Rules, frame ids and structure:
`agent-os/specs/2026-12-22-0100-ui-shift-v4/shape.md`. Rows B337-B355 build it.

| Picture                       | Figma    | Shows                                                                                         |
| ----------------------------- | -------- | --------------------------------------------------------------------------------------------- |
| `foundations.png`             | 288:230  | Jovi blue, warm ink and paper scale, status colors, Inter type, radius                        |
| `components.png`              | 287:36   | Icons, Button (pill, all states), Badge (dot + text), Checkbox, Avatar, Input, Nav, Segmented |
| `screens-ledger.png`          | 303:1707 | Ledger v4.4: web Jobs, web Today, phone Today, Job, Close the job, Motion and feel card       |
| `jobs-table.png`              | 327:2679 | Final web Jobs table (use this, not the Jobs frame above)                                     |
| `jobs-table-job-open.png`     | 327:3255 | A job open beside the list                                                                    |
| `jobs-table-small-screen.png` | 327:3868 | The same list under 900 px                                                                    |

`ux-review/` has the approved Today, Job, Close, New job and Money screens. They win over the same
screens in `screens-ledger.png`.

`login/` has the approved log in, create account and reset screens, web and phone.

`insights/` has the approved analytics screens for owners and techs, web and phone.

`side-panel/` has the approved web side panel: job, close the job, New job, customer and tech. It wins over the
small job panel in `jobs-table-job-open.png`.

`onboarding/` has the approved setup steps and business settings, web and phone.

`invite-tech/` has the approved invite form (text, WhatsApp, email), the phone Team screen, the join page and the
invite email.

`tech-accounts/` has the approved screens for techs: adding a job for an owner, and techs on the web.

`calendar-customers/` has the approved web calendar, the phone Jobs, calendar and customer screens, and the one word
for each job status.

`job-by-link/` has sending a job to someone without the app: the owner's screens, the page they open, and Jobs to settle.

`paid-features/` has the admin page and what an owner and a tech see of plans and limits. Approved 2026-12-25.

`empty-states/` has what each screen shows before there is any data, web and phone.

`job-actions/` has Change tech, the map choice and copy on a job, web and phone. It adds to `ux-review/` and `side-panel/`.

`backgrounds/` has the approved backgrounds, dark mode and the Appearance page, web and phone.

`bax/` has the approved character: 15 screens, poses and moving pictures. Its web log in wins over `login/web-log-in.png`.

Screens not drawn in v4 are built from the v4 components with the same rules. While the move
runs, older folders here still show the v3 look; B355 re-exports everything with `design-sync`.

`today-waiting/` has Today with Rest of today, Coming up and Do it now, web and phone. It adds to `ux-review/`.

`job-type-questions/` has What to ask: the questions of a job type, picked by the owner, web and phone.
