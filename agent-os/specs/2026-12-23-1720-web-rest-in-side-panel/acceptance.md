# Acceptance: the rest of the web in the side panel

Each line becomes one test with the same words. "The shared panel" is `Drawer` in `@jovi/ui/web`.

## Jobs

- [x] Given Jobs, when Filters is pressed, then the filters are in the shared panel and the page is dimmed
- [x] Given the filters, when the dimmed page is pressed, then they stay open; Show N jobs closes them and the focus is back on Filters
- [x] Given a job open beside the list, when Filters is opened and Escape is pressed, then only the filters close
- [x] Given a job, when Edit is pressed, then the form is in the shared panel in the job's place, dimmed; Cancel goes back to the job and sends nothing
- [x] Given Edit job and a busy tech, when Escape is pressed in the check, then only the check closes and what was picked stays
- [x] Given an offered job, when Resend is pressed, then the list is in the shared panel in the job's place, dimmed; Cancel goes back to the job and sends nothing
- [x] Given Edit job was closed while it saved, when it is opened again and the old answer comes (a busy tech, a refusal, saved), then the new form stays as it is
- [x] Given a busy answer came after Edit job was closed, when Edit is pressed again, then no check shows

## Assign and move

- [x] Given a calendar 1200 px or wider, when Assign tech is pressed, then it is in the shared panel beside the calendar, which keeps its room, is not dimmed and shows the preview of the picked tech
- [x] Given Assign is open, when Move is pressed on another job, then the panel shows that job
- [x] Given a page under 1200 px, when Assign is open, then the page is dimmed
- [x] Given Assign is open, when Cancel is pressed, then the focus is back on the button that opened it
- [x] Given a busy tech, when Escape is pressed in the check, then only the check closes and Assign stays
- [x] Given Today 1200 px or wider, when Assign is pressed, then the shared panel is beside the page, which keeps its room, also while the job loads or can't be read
- [x] Given Assign was sent for one job and Move is open on another, when the first goes through, then the open panel and its pick stay
- [x] Given Assign was sent for one job and Move is open on another, when the first fails (no answer, a busy tech), then a line on the page names that job, and the open panel shows nothing of it
- [x] Given an assign is on its way, when Move is pressed for another job, then that one is sent too
- [x] Given a job whose assign is on its way, when it is opened again, then its button is off, and a busy answer opens the check for the tech that was sent
- [x] Given Assign was closed while it was sent, when it fails, then the page says so until the line is closed
- [x] Given Assign was closed on Today while it was sent, when it fails, then a line on Today names the job until Assign is pressed on it again

## Money

- [x] Given Money 1200 px or wider, when a tech is pressed, then the balance is in the shared panel beside the table, which keeps its room; another tech changes the panel
- [x] Given an old settlement, when it is pressed, then it is in the shared panel beside the table, with no button but Close
- [x] Given more than one question, when they are opened, then the list is in the shared panel beside the page; answering one dims the page, and going back shows the list
- [x] Given the questions or an old settlement beside the table, then Last settled and Settle up may leave the table, and a press on a tech opens their balance with Close week
- [x] Given a tech whose name was erased, when their balance is opened, then the panel names Removed person

## The old Drawer

- [x] Given the move is done, then the old Drawer file is gone and `features/ui` has no Drawer
- [x] Given everything these panels did before, then their tests still pass (only where they look for the panel changes)

## Permissions

No change: who sees Edit, Resend, Assign, Close week and Accept stays as it is, and the tests for it stay.

## Out of scope

- The checks and the photo that still use `OverPanel`, and the old `Dialog` (part 2)
- New fields, words or money rules
