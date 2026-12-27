# Acceptance: three finds after the release

## Backgrounds (B881)

- [x] Given a drawn background and a narrow page, when Today opens on the web or the phone, then the drawing with its main part shows under the greeting, and the first card starts after it
- [x] Given room beside the words, then the drawing stands there as before, and no card moves
- [x] Given a very narrow page, then the drawing is smaller, not cut
- [x] Given a background with no drawing, then Today has no extra room

## Call (B882)

- [x] Given an owner who also does jobs, when they are late, then Needs you, the Jobs table and the calendar have no Call for that job
- [x] Given Your techs, then the owner's own row has no Call; another tech's has
- [x] Given the owner's own Insights page, web and phone, then there is no Call

## Closed time (B883)

- [x] Given a done job, then the lists, the Jobs table, the calendar and the date filters have it at the time it was closed
- [x] Given it was planned for another business day, earlier or later, then its row says "Originally" with that day; on the same day it doesn't
- [x] Given a job for now that is done, then it stands at its close and says no planned day
- [x] Given a canceled or an open job, then it stands where it did
- [x] Given the web's Day calendar, then a done job's block ends at its close, never before midnight, and a longer one says "Done, 4:12 PM"
- [x] Given its page, then the head says the day and time it was closed
- [x] Given an imported job, then it still has only a day
