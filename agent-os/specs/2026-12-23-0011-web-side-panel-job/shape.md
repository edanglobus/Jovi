# Shape: the shared side panel, then the job in it (B374)

The B374 part of `../2026-12-22-2300-web-side-panel/` (approved by Edan 2026-12-22): its rules,
status table and "Kept" list hold here and are not repeated. Pictures: `design/v4/side-panel/`
`web-job`, `web-job-done`, `web-job-not-loaded`, `phone-size-job`; the Back link is drawn in
`web-close-job`. No API, contract or table change.

## The shared panel: `packages/ui/src/web/Drawer.tsx`

No app screen uses it yet, so it changes in place. 560 px, head and footer fixed, body scrolls.

| Prop              | What it does                                                                                        |
| ----------------- | --------------------------------------------------------------------------------------------------- |
| `modal` (true)    | true: typing, always dimmed. false: looking, beside the page from 1200 px, dimmed under it          |
| `back`            | `{ label, onBack }`: the link above the title                                                       |
| `facts`, `links`  | The line under the title, then Call, Text and Map                                                   |
| `main`, `actions` | The next step, last on the right; the others before it, a destructive one at the start              |
| `moreLabel`       | Under 600 px `actions` go in a `Menu` behind this button. No `main`: the last action stays a button |
| `footer`          | Free content in place of `main` and `actions` (forms)                                               |

- A press outside closes only a looking panel that is dimmed. Beside the page it does nothing to
  the panel, so a row click just changes the job
- Beside the page: a labeled region with no `aria-modal` and no focus trap. Dimmed: a modal dialog
- `DRAWER_ROOM`, a class from the same file: the page keeps 560 px free from 1200 px while open
- B380, B321, B469 and B470 use these props as they are. `features/ui/Drawer.tsx` is not touched

## Where each status's footer comes from

The status word in the head is the table row's, but `offered` reads "Offered". Buttons follow the detail's status and show on the same permissions as today (display only).

| Status                  | Main                                   | Others                                              |
| ----------------------- | -------------------------------------- | --------------------------------------------------- |
| `new`                   | Send to N free techs (`job.assign`)    | Cancel job (`cancelShown`), Edit job (`edit.shown`) |
| `offered`               | Resend (`job.assign`), `resend.onOpen` | the same two                                        |
| `accepted` to `arrived` | none until B321                        | the same two                                        |
| `done`                  | none                                   | Correct the amount (`correction.shown`)             |
| `canceled`              | none                                   | none, so no footer                                  |

While the share change is open: Cancel and Save share. In the correction form: Cancel and Save
correction. Details loading or failed: no footer.

- **Who can take it** (`new`, `offered`, with `job.assign`) replaces Choose a tech: `getFreeTechs`
  is read when the job opens; Assign sends `assignJob` at once. Row words from `freeUntil`,
  `clashes` and `jobsThatDay`; an offered job also says who holds an offer (`openOffers`)
- **N free techs**: `overlapMinutes` 0, not `current`, not the caller, not in `declinedTechIds`, not
  refused in this send. Sent as `techIds` through `sendOffers` (`resendTo`), one call at a time
- **Correct the amount** opens today's form in the same panel, modal, with Back

## Every part of today's `JobDrawer.tsx`

| Today                                    | In the new panel                                                           |
| ---------------------------------------- | -------------------------------------------------------------------------- |
| Title, status pill, urgent, When, Tech   | Head: status dot, number and urgent; customer; type, time, length, tech    |
| Customer card, Open, No access           | Call, Text, Map in the head; Details, with "Open {name}"                   |
| Custom fields (B370), lead source        | Details, in the API's order; "Found you on"                                |
| Offered banner and a failed Resend       | Same banner on top; its Resend button moves to the footer                  |
| Cancel and share banners                 | On top, same words                                                         |
| Choose a tech, Tech busy, failed assign  | Who can take it, same `Dialog` and banner; `LateAssigns` stays on the page |
| Payment (no correction permission)       | Money: amount, method, closed time                                         |
| Money card and correction (B240, B260)   | Money, then the form behind Correct the amount; `PartsConfirmDialog` stays |
| Open job's price and share change (B296) | Money, changed in place                                                    |
| Close photo and overlay (B314)           | Photo of the finished work                                                 |
| Estimate card (B334)                     | After Money, as it is                                                      |
| Timeline                                 | History, newest first (as drawn)                                           |
| Cancel dialog; Edit job and Resend to    | As they are; the last two stay in the old Drawer until B470                |

New here: why a tech gave the job back (`givenBack`). The API sends it, only the phone shows it today.
"Erase a turned off tech" and "Show more jobs" are in the member and customer drawers: B469.

## Money of a done job

From `previewJobCorrection`, no sums in the app: amount, parts, then by `paidTo`:
tech has it: "{name} keeps" `techShareCents`, "{name} gives you" `businessShareCents`;
business has it: "You give {name}" `techShareCents`, "You keep" `businessKeepsCents`.

## Differences from the pictures (the API does not send it)

- "plus 35% of $173.00": no field for the $173.00, so a Tech share row shows the percent
- "Parts Dani paid for": the API sends all parts as one sum, so the label is "Parts"
- "Apt or gate" on its own: it is saved inside the address, so it shows there

## Files

- `packages/ui/src/web`: `Drawer.tsx`, `Drawer.test.tsx`, `Drawer.stories.tsx`, a line in `index.ts`.
  Uses `ButtonLink` and `Button` unchanged. `Menu.tsx` changes: the focus goes back to its button before
  the picked action runs, so a dialog the action opens keeps it (B460, PR 758, may change `Menu` too)
- `DataTable`: `besideNeeds` on a column and `rowOpen.beside`, so only a table with a looking panel
  beside it drops columns (Money's tables sit behind an old, dimmed drawer and stay whole)
- `packages/ui/visual`: `keys.spec.ts`, the drawer pictures
- `apps/web/src/features/jobs`: `JobDrawer.tsx` (split: head, `WhoCanTakeIt`, `JobDetails`,
  `JobMoney`, `JobHistory`), `ChooseTech.tsx` goes, `CorrectionCards`, `ShareCards`,
  `ClosePhotoCard`, `pages/jobs-page.tsx` (room for the panel), `hooks/use-choose-tech.ts`,
  a new `hooks/use-send-free.ts`, `assign.ts`, `correction.ts`, `detail.ts`, a new `footer.ts`
- `apps/web/src/i18n/en.ts`; `apps/web/AGENTS.md`, `packages/ui/AGENTS.md`
