# Acceptance: the web job panel's last old parts

Each line becomes one test with the same words. "The shared dialog" is `Dialog` in `@jovi/ui/web`.

## Checks over a panel (B549)

- [x] Given an open job, when Cancel job is pressed, then "Cancel this job?" is the shared dialog over the panel, with the reasons, Keep job and Cancel job
- [x] Given Cancel this job? with Other and a typed reason, when the dimmed page is pressed, then it stays open with what was typed
- [x] Given Cancel this job?, when Escape or Keep job is pressed, then only the check closes, nothing is sent and the focus is back on Cancel job
- [x] Given a cancel gets no answer, then the reason shows in the check with Try again, which sends the same call
- [x] Given parts above the amount in a correction or a close, then "Are you sure?" is the shared dialog; Escape or Cancel keeps the form and what was typed
- [x] Given a busy tech in the job, in Edit job or in Assign, then the check is the shared dialog, and its main button is the safe one: Pick another tech or Change time
- [x] Given a busy tech in Assign and techs free then, when a free tech is pressed in the check, then that tech is picked and the check closes
- [x] Given a check over a job on a page under 1200 px, when the check or the dimmed page is pressed, then the job's panel stays open
- [x] Given a check whose opener is off or gone, when it closes, then the focus is in the panel, never on the page's body

## The photo (B549)

- [x] Given a done job's photo, when it is pressed, then it opens in the shared dialog with the job's title, the photo, its caption and Close
- [x] Given the photo is open, when Escape, Close or the dimmed page is pressed, then only the photo closes and the focus is back on the photo in the panel

## The old parts (B549, B490)

- [x] Given the move is done, then `features/ui` has no `Dialog`, `OverPanel` or `drawer` file, and its door has none of them
- [x] Given the files of Jobs, then none imports `Button`, `buttonStyle` or `offStyle` from `features/ui`
- [x] Given the free techs can't be read in Resend to, then Try again is a v4 button and reads them again
- [x] Given Correct the amount, when Change is pressed by the tech share, then the percent can be changed, as before

## An edit refused late (B550)

- [x] Given Edit job was closed with its panel while it saved, when the save is refused, then a line on the page names the job and says why, until Close is pressed
- [x] Given a late answer of `tech_busy`, `validation_failed`, 404, 403, no answer or a 5xx, then the line has the words of `shape.md` for it, and a try that may have saved says to open the job and look
- [x] Given another job is open when the refusal comes, then the page names the first job and the open panel shows nothing of it
- [x] Given Cancel went back to the job while it saved, when the save is refused, then the job's panel says so, and the page does not
- [x] Given Edit job is open again on that job when the old refusal comes, then the new form stays as it is, and the line shows on the job after Cancel
- [x] Given a late refusal on the page, when that job is opened, then the line is gone
- [x] Given Edit job was closed while it saved, when it is saved, then no line shows and the jobs are read again
- [x] Given a job opened from Calendar, Customers or Team, when its edit is refused after the panel closed, then that page shows the line

## The slow tests (B516)

- [x] Given the three slowest close job tests of `shape.md`, then each case is a test of its own with every check it had; in the two loops of five none takes over half of what its loop took (the loop of two is only split, see `shape.md`)

## Whole

- [x] Given everything these checks did before, then their tests still pass (only where they look for the check changes)

## Permissions

- [x] Given a late refusal of business A's job, when the page shows business B, then the line is gone

Nothing else changes: who sees Cancel job, Edit job, Assign and Correct the amount stays as it is, and the
API decides on each call.

## Out of scope

- A cancel or a Resend refused after its panel closed: they say nothing today either (new backlog row)
- The old `Button` in Money, Notifications and the calendar's Assign panel (Try again), and the filter chips
- The form fields of Edit job, Resend and Correct the amount
