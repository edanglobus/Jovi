# Acceptance: Undo on "Job sent" after a good pull back (B252, B250)

Source: B233 spec `../2026-12-18-1600-undo-job-sent/` (acceptance "App: Undo on the toast"),
#363 AI review (the toast can stay on `sending` if the board read rejects), backlog B250 (Undo
also reloads the Today calendar view). Lines test the app logic (`features/new-job/sent-toast.test.ts`,
`features/calendar/calendar.test.ts`).

## App: Undo on the toast

- [ ] Given `pullBackJob` answers 200, when it lands, then the toast goes away and both Today views (board and calendar) of that business are read again
- [ ] Given `pullBackJob` answers 200, when reading the board again fails, then the toast still goes away and the calendar is still read again
- [ ] Given the calendar of a business for any day or week, when its query key is built, then it starts with that business's calendar key (so one reread covers every day and week)

## Permissions

- No change: Undo sends the same `pullBackJob` (B233 covers who may send it)

## Out of scope

- Showing a message when the reread fails: the job was pulled back; the next 15 s refresh catches up
- Any API or database change
