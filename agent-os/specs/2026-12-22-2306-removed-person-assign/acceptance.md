# Acceptance: "Removed person" in the calendar's Assign drawer (B466)

Each line becomes one test with the same words. Tests: `features/calendar/hooks/use-assign.dom.test.tsx`
and `features/dashboard/today-page.dom.test.tsx` (whole pages with a fake API).

- [x] Given a free tech whose name the API answers as "", when the owner picks them in the calendar's Assign drawer, then the row reads "Removed person", the button "Assign to Removed person", the note names them and the preview block reads "Removed person · 5:00 PM · preview"
- [x] Given a busy tech whose name the API answers as "", when the assign answers 409 `tech_busy`, then the check reads "Removed person is busy then", its text names them and the last button is "Assign to Removed person anyway"
- [x] Given another tech is busy and the tech with no name is free, when the check shows, then their button reads "Removed person"
- [x] Given a job to move and a tech whose name the API answers as "", when the owner picks them, then the button reads "Move to Removed person"
- [x] Given a no tech job on Today and a free tech whose name the API answers as "", when Assign is pressed and they are picked, then the row reads "Removed person" and the button "Assign to Removed person"

## Permissions

No change: the same call with the same `businessId`; the API checks `job.assign` as before.
