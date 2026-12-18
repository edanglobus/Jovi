# Tasks: Undo on "Job sent" after a good pull back (B252, B250)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-18

Approval note: both lines follow the approved B233 behavior ("the toast goes away and the board is
read again") and the #363 review; the calendar is the other Today view of the same board data.

- [ ] 1. Spec: acceptance, standards
- [ ] 2. Red: `sent-toast.test.ts`, `calendar.test.ts`
- [ ] 3. Green: rereads caught in `sent-toast.ts`; `calendarKey` in the calendar door; `JobSentToast` reads board and calendar
- [ ] 4. `pnpm verify` green, reviews, PR ready
