# Acceptance: Today talks to you (B864)

## Title and line

- [x] Given a person named Sam Carter, when Today opens at 5:00, 12:00, 17:00 and 22:00 by the phone, then the title is "Morning, Sam", "Afternoon, Sam", "Evening, Sam" and "Hi, Sam", and at 4:59 still "Hi, Sam"
- [x] Given no name, or one not read yet, then the title is only "Morning"
- [x] Given Today on the phone, when the name is read, then the page's title has it
- [x] Given three jobs with no tech, then an owner's line ends "3 still need a tech. First: Lucy Hart, 9:02 AM."; given one, "1 still needs a tech: Lucy Hart, 9:02 AM."; given none, the line is as before
- [x] Given more rows than the board lists, then the line gives no count, as it could be too low
- [x] Given that first job has no customer name, no set time or another day, then its job type stands for the name, the time is left out, or its day is said

## What a tech earned today

- [x] Given a tech with no job left today, when their week is read, then Today says "Nothing waiting right now", today's sum and "2 jobs closed so far"
- [x] Given two jobs closed today, then "Done today" lists each with its closing time and pay, last closed first; with a job still to do, the sum is on the list's band
- [x] Given midnight has passed in the business's time zone, then the sum is $0.00 and the line "No jobs closed yet today", also with a week that was read before midnight
- [x] Given two employers in different time zones, then each one's own today is summed
- [x] Given one of two weeks not read or failed, then no sum shows; given one refused, then the other's sum shows
- [x] Given a job still to do today, or one they are on, then "Nothing waiting" does not show; given one tomorrow, then the card shows over it
- [x] Given a job left open from before midnight, or those jobs not read yet, then "Nothing waiting" does not show
- [x] Given a job closed elsewhere while Today is open, then the sum is read again by itself, each minute
- [x] Given an offer waits for an answer, then "Nothing waiting" does not show
- [x] Given a person with a board, or without `balance.view_own`, then their own pay is not asked and Today is as before
- [x] Given the amount can't be read, then the empty next job card shows as before

## Out of scope

- The web's Today (greets already), notices, anything that decides a shift has ended
