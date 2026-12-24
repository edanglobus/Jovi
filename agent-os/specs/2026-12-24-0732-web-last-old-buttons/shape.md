# Shape: the last old buttons of web Money, Notifications and Assign (B588)

Left out of PR 870 (`../2026-12-24-0140-web-panel-checks/`, "Out of scope"), which did the job panel. Look only:
words, order, what a press does and when a button is off stay as they are. No route, contract, table or permission.

Approved sources: the Button rules in `../2026-12-22-0100-ui-shift-v4/shape.md` ("Buttons": one
Primary per view, Tertiary for "See more") and `design/v4/side-panel/` (`web-job.png`, `web-team-member.png`). `design/v4` has no folder for
Money's panels or the web notifications panel, and `calendar-customers/` doesn't draw Assign open. Those places take
the button that does the same job in the pictures above.

## Each place

All become `Button` of `@jovi/ui/web`, size `sm` (36 px, as every button in the panel pictures).

| File (`apps/web/src/features/`)            | Button                                        | Today  | Variant     | As in                                         |
| ------------------------------------------ | --------------------------------------------- | ------ | ----------- | --------------------------------------------- |
| `money/components/TechDrawer.tsx`          | Try again, more lines failed                  | ghost  | `secondary` | Try again in the job panel (`JobMoney`)       |
| `money/components/TechDrawer.tsx`          | Show more                                     | ghost  | `tertiary`  | "Show older jobs", `web-job.png`              |
| `money/components/QuestionsDrawer.tsx`     | Accept and pay, one per question              | accent | `secondary` | Assign on each tech, `web-job.png`            |
| `money/components/QuestionsDrawer.tsx`     | Show more                                     | ghost  | `tertiary`  | "Show older jobs", `web-job.png`              |
| `money/components/SettleConfirm.tsx`       | Cancel                                        | ghost  | `secondary` | Cancel, `web-team-member.png`                 |
| `money/components/SettleConfirm.tsx`       | Mark as received / Mark as paid, or Try again | accent | `primary`   | Save share, `web-team-member.png`             |
| `notifications/.../NotificationRow.tsx`    | Download                                      | ghost  | `secondary` | Settle up in a section, `web-team-member.png` |
| `notifications/.../NotificationsPanel.tsx` | Try again                                     | ghost  | `secondary` | Try again in the job panel                    |
| `calendar/components/AssignDrawer.tsx`     | Try again, techs failed                       | ghost  | `secondary` | Try again in Who can take it                  |
| `calendar/components/AssignJob.tsx`        | Try again, the job couldn't open              | ghost  | `secondary` | Try again in the job panel                    |

`onPress` becomes `onClick`, called with no argument as today. `TechDrawer` and `AssignDrawer` then import one
`Button`, so the `PanelButton` alias goes. The footers there and in `AcceptAsk` are v4 already.

## States

- **Off**: Confirm while offline, on held data or while it sends, and Download while its file is asked. Same
  `disabled`, now at the v4 45%. No spinner and no new word
- **Focus**: the v4 ring in place of the browser's outline. Tab order and where the focus goes on closing don't change

## Decided by autopilot (small, easy to change)

- **Accept and pay in the list is secondary**: it repeats per question and only opens the answer. The answer's own
  footer keeps the one primary
- **A Try again beside a line is secondary**: the primary one in `web-job-not-loaded.png` is for a whole panel that
  failed, which is `ErrorState`. In a tech's panel `ErrorState` stands beside Close week or the confirm step, which
  hold the one primary: its Try again is secondary there (`retryVariant`), and primary when it is alone
- **Show more keeps its own width at the start**: today it is as wide as the panel, which blue text with a soft
  blue hover shouldn't be

## The old `Button` stays, for B355

After this no feature imports it, but `features/ui/Button.tsx` can't be deleted here:

| Still needs it                                                                          | What                                                                                              |
| --------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| `features/ui/EmptyState.tsx`                                                            | `Button` for its action; its one caller is `insights` (`OwnerStates.tsx`; PR 895 has that folder) |
| `features/shell/pages/shell-pages.tsx`                                                  | `buttonStyle` on Not found's link                                                                 |
| `features/ui/Banner.tsx`, `EmptyState.tsx`, `features/jobs/components/PanelBanners.tsx` | the `Action` type                                                                                 |
| `features/ui/components.test.tsx`                                                       | the `buttonStyle` check                                                                           |

B355 already deletes the old kit, `EmptyState` with it. `features/ui/index.ts` is left alone too: PR 894 has that folder.

## Touches

`apps/web/src/features/money`, `apps/web/src/features/notifications`, `apps/web/src/features/calendar`,
`apps/web/src/features/ui/ErrorState.tsx`, `apps/web/src/features/ui/people-parts.test.ts` (the import guard, test only). No DB tables.
