# Shape: the web job panel's last old parts (B549, B490, B550, B516)

Four small rows about one place, in one PR. Approved sources: `../2026-12-23-1720-web-rest-in-side-panel/`
("Part 2") for the checks, `../2026-12-22-2300-web-side-panel/` for the panel and its buttons,
`../2026-12-22-2302-web-assign-follow-ups/` (B443, `LateAssigns`) for the late edit.
Look: `design/v4/side-panel/` and the checks already on the `@jovi/ui/web` `Dialog` (`LeaveCheck`,
`InvoiceCheckDialog`). No new route, contract, table or permission.

## B549: the checks and the photo

Already on the shared `Dialog`, nothing to do: turn off, erase, invoice checks, estimate checks, delete
account, leave a form. Still on the old one:

| Check                      | File                                     | Buttons, in their order (bold: the main one)        |
| -------------------------- | ---------------------------------------- | --------------------------------------------------- |
| Cancel this job?           | `jobs/components/CancelDialog.tsx`       | Keep job, Cancel job (`destructive`, as Erase)      |
| Are you sure? (parts)      | `jobs/components/PartsConfirmDialog.tsx` | Cancel, **Save anyway / Close anyway**              |
| Tech busy, from the job    | `jobs/components/WhoCanTakeIt.tsx`       | Assign anyway, **Pick another tech**                |
| Tech busy, Edit job        | `jobs/components/EditJob.tsx`            | Save anyway, **Change time**                        |
| Tech busy, Assign and Move | `calendar/components/TechBusyDialog.tsx` | Assign / Move to Mike anyway, **Pick another tech** |
| The photo, full size       | `jobs/components/PhotoOverlay.tsx`       | Close                                               |

Words, what is asked and what is sent stay as they are. Then `ui/OverPanel.tsx`, `ui/Dialog.tsx`,
`ui/drawer.ts`, their door lines and the tests of `drawer.ts` go: Base UI keeps the keys and the focus.

## B490: the job panel's buttons

Its footer is v4 since B374. What is left, besides the checks: Try again in Resend to
(`ResendTechs.tsx`) and Change by the tech share in Correct the amount (`CorrectionCards.tsx`, a `TextLink`).

## B550: an edit refused late

`useEditJob` drops an answer that comes after its form went. A refusal is now kept, with the job's title
taken when it was sent, in the same `useLateFailures` as assigns, sends, closes and corrections, and joins
`late` in `use-job-panel.ts`. So Jobs, Calendar, Customers and Team all show it.

Title: "Couldn't change AC service call · #1042" (its number). The reason:

| Answer                            | Words                                                    |
| --------------------------------- | -------------------------------------------------------- |
| `tech_busy`                       | The tech has another job then. (as a late assign)        |
| `validation_failed`               | the API's first message                                  |
| 404, `illegal_status_change`      | This job can't be edited anymore. (as in the form)       |
| 403                               | You can't edit jobs in this business.                    |
| no answer (`service_unavailable`) | No answer came back. Open the job to see if it changed.  |
| another 5xx                       | Something went wrong. Open the job to see if it changed. |
| anything else                     | Something went wrong. Open the job to change it again.   |

If the job's own panel is open when the answer comes (Cancel in the form goes back to the job), the panel
says it on top of the job (`PanelBanners`), as a late correction does.

## B516: the slow tests

Timed alone on a free machine, twice. The slowest are loops that draw the whole page once per case:

| Test (`apps/web/src/features/jobs/`)                               | Now          | Cases |
| ------------------------------------------------------------------ | ------------ | ----- |
| `close-job-stays`: a close that failed after its panel closed      | 1.2 to 1.6 s | 5     |
| `close-job-stays`: such a try, the panel closed or another job     | 1.4 to 1.5 s | 2     |
| `close-job`: cash, check, Zelle, Venmo, card and who has the money | 1.3 to 1.5 s | 5     |

Each case becomes its own test (`it.each`), with every check it has now. The row says two; the third is as
slow, so it goes along. No timeout is raised.

After: the five late words 0.5 to 0.6 s each, the five methods 0.3 to 0.4 s, all under half. The loop of two
does not get there: 0.7 to 1.1 s each, next to 1.6 to 2.1 s for its loop on the same busy machine. Two
cases can't both be under half of what they took together, so that acceptance line stays open and B516 stays in
the backlog for that loop.

## Decisions (Autopilot default, Edan can change)

- **All five checks are `alertdialog`**: a press on the dimmed page does nothing, as today. The `dialog` role
  closes on it, and would lose a typed cancel reason. The photo is a `dialog`: a press beside it closes it
- **Tech busy keeps its safe button as the main one**: Pick another tech, Change time
- **The photo is a wide card** on the dimmed page, no longer a black page. Same title, caption and Close
- **Cancel reasons are the panel's own pick rows** (`DrawerPicks`), and Other opens an `Input`. Its hint
  "Type a short reason" shows in that field, no longer under Other before it is picked
- **The main button is last** (the v4 order), so Tech busy reads Assign anyway, Pick another tech. Two old test
  lines had it the other way and are replaced: `jobs-page.dom.test.tsx` ("Pick another tech" first) and
  `use-assign.dom.test.tsx` ("Assign to Removed person anyway" last)
- **One part for the five checks**: `PanelCheck` in `features/ui`. Leaving it gives the focus back to its opener;
  the way on gives it to the panel, as a canceled job has no Cancel job
- **A save refused as busy whose panel closes while the busy words are read** is late too, and says so

## Keep in mind

- These checks sit beside the `Drawer` in React, not inside it. A press or Escape in a check must not
  reach a looking panel under 1200 px, which closes on a press outside. Test it at both widths
- The button that opened a check can be off or gone when it closes: the panel takes the focus then (`useOpenerFocus`)
- An open Edit form stays as it is when an older answer comes (B470): the line waits for the job behind it
- First load budget: the checks load with the Jobs page, not at the start
