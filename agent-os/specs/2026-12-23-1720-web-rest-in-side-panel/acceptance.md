# Acceptance: the rest of the web in the side panel

Each line becomes one test with the same words. "The shared panel" is `Drawer` in `@jovi/ui/web`.

## Jobs

- [ ] Given Jobs, when Filters is pressed, then the filters are in the shared panel and the page is dimmed
- [ ] Given the filters, when the dimmed page is pressed, then they stay open; Show N jobs closes them and the focus is back on Filters
- [ ] Given a job open beside the list, when Filters is opened and Escape is pressed, then only the filters close
- [ ] Given a job, when Edit is pressed, then the form is in the shared panel in the job's place, dimmed; Cancel goes back to the job and sends nothing
- [ ] Given Edit job and a busy tech, when Escape is pressed in the check, then only the check closes and what was picked stays
- [ ] Given an offered job, when Resend is pressed, then the list is in the shared panel in the job's place, dimmed; Cancel goes back to the job and sends nothing

## Assign and move

- [ ] Given a calendar 1200 px or wider, when Assign tech is pressed, then it is in the shared panel beside the calendar, which keeps its room, is not dimmed and shows the preview of the picked tech
- [ ] Given Assign is open, when Move is pressed on another job, then the panel shows that job
- [ ] Given a page under 1200 px, when Assign is open, then the page is dimmed
- [ ] Given Assign is open, when Cancel is pressed, then the focus is back on the button that opened it
- [ ] Given a busy tech, when Escape is pressed in the check, then only the check closes and Assign stays
- [ ] Given Today 1200 px or wider, when Assign is pressed, then the shared panel is beside the page, which keeps its room, also while the job loads or can't be read

## Money

- [ ] Given Money 1200 px or wider, when a tech is pressed, then the balance is in the shared panel beside the table, which keeps its room; another tech changes the panel
- [ ] Given an old settlement, when it is pressed, then it is in the shared panel beside the table, with no button but Close
- [ ] Given more than one question, when they are opened, then the list is in the shared panel beside the page; answering one dims the page, and going back shows the list
- [ ] Given a tech whose name was erased, when their balance is opened, then the panel names Removed person

## The old Drawer

- [ ] Given the move is done, then the old Drawer file is gone and `features/ui` has no Drawer
- [ ] Given everything these panels did before, then their tests still pass (only where they look for the panel changes)

## Permissions

No change: who sees Edit, Resend, Assign, Close week and Accept stays as it is, and the tests for it stay.

## Out of scope

- The checks and the photo that still use `OverPanel`, and the old `Dialog` (part 2)
- New fields, words or money rules
