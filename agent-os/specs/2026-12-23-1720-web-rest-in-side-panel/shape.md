# Shape: the rest of the web in the side panel (B470)

Source, approved by Edan on 2026-12-22: `../2026-12-22-2300-web-side-panel/` ("Every other panel").
Look: `design/v4/side-panel/`. No new route, contract, table, permission or word.

## What moves

Every use of the old `Drawer` (`apps/web/src/features/ui`, 420 px) goes to `Drawer` in `@jovi/ui/web`
(560 px). What each one shows, asks and sends stays as it is.

| Panel                       | File                                    | Kind    | Footer                          |
| --------------------------- | --------------------------------------- | ------- | ------------------------------- |
| Filter jobs                 | `jobs/components/FilterDrawer.tsx`      | typing  | Reset, **Show N jobs**          |
| Edit job                    | `jobs/components/EditJob.tsx`           | typing  | Cancel, **Save changes**        |
| Resend to                   | `jobs/components/ResendTechs.tsx`       | typing  | Cancel, **Resend to N**         |
| Assign tech, Move           | `calendar/components/AssignDrawer.tsx`  | looking | Cancel, **Assign to / Move to** |
| Assign on Today, loading    | `calendar/components/AssignJob.tsx`     | looking | none                            |
| A tech's balance, settle up | `money/components/TechDrawer.tsx`       | looking | **Close week**                  |
| An old settlement           | `money/components/SettlementDrawer.tsx` | looking | none                            |
| Questions, the list         | `money/components/QuestionsDrawer.tsx`  | looking | none                            |
| One question's answer       | `money/components/QuestionsDrawer.tsx`  | typing  | as today (`AcceptFooter`)       |

Typing is `modal`: the page is dimmed and a click outside loses nothing. Looking is `modal={false}`:
from 1200 px beside the page, which keeps its room (`DRAWER_ROOM`), under it dimmed.

Then these go: `ui/Drawer.tsx`, its tests, its door line and `DRAWER_WIDTH`. `ui/drawer.ts` (keys) stays
for the old `Dialog` and the photo.

## `OverPanel`, every use

| Use                                        | Now                                           |
| ------------------------------------------ | --------------------------------------------- |
| Filters (`jobs-page.tsx`)                  | gone: the shared panel has its own layer      |
| Tech busy in Edit job                      | was inside the old Drawer, now in `OverPanel` |
| Tech busy in Assign (`TechBusyDialog`)     | had no layer of its own, now in `OverPanel`   |
| Tech busy in the job, Cancel, Parts, photo | stays, part 2                                 |
| Turn off, erase (`team`)                   | stays, part 2                                 |

**Part 2, its own backlog row**: these checks become the `@jovi/ui/web` `Dialog`, then `OverPanel`, the
old `Dialog` and `ui/drawer.ts` go. It is a new look for eight dialogs, not a move, and the approved spec
asks only that the old Drawer goes.

## Decisions (Autopilot default, Edan can change)

- **Assign and Move are looking, not typing**: picking a tech draws a dashed preview on the calendar, which
  a dimmed page would hide. Another job's Assign changes the panel, as today
- **The answer to a question is typing**: it has amounts to fill in. The list before it is looking
- **Cancel in Edit and Resend goes back to the job**, X closes the whole panel, as today. No Back link beside it

- **Beside a panel, Money's table drops what does not fit** (Last settled, the Settle up button: the panel
  has Close week; beside the questions or an old settlement, a press on a tech opens it), as the Jobs table does, and the calendar brings the picked tech's preview into view

## Keep in mind

- The shared Drawer gives the focus back only when it closes itself. One taken away by a Cancel button or a
  landed send needs `returnTo` (`useReturnFocus`)
- A page beside a panel can open another job before the first answers: an answer acts only on its own job's
  panel, a late failure is a line on the page (`LateAssigns`)
- Give each a `subject` (tech, settlement, job or question id): with the title as subject, a new title
  draws the body again
- PR 817 changes `features/ui/index.ts` too: only the Drawer line goes here
