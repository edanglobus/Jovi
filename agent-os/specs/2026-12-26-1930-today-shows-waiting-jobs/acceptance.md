# Acceptance: Today shows every waiting job, and "Do it now"

Each line becomes one test with the same words.

## Coming up in the API

- [x] Given an accepted job tomorrow and one next week, then `comingUp` lists both, the earliest first, with the count
- [x] Given a job that starts at 11 PM today by the business time zone and is tomorrow in UTC, then it is not under Coming up
- [x] Given a job after today that is new, offered, on the way, done, canceled or deleted, then it is not under Coming up
- [x] Given 12 such jobs, then 10 are listed and the count is 12
- [x] Given another business's jobs, then none show; without `customer.view` the name is null
- [x] Given an answer of an older API without `comingUp`, then the app reads an empty one

## Do it now in the API

- [x] Given the job's tech and an accepted job tomorrow, when they do it now, then it is planned for now, still accepted, and no one is told
- [x] Given an owner and Carlos's job tomorrow, when they do it now, then Carlos gets one `job_changed` notice
- [x] Given a job whose start passed, when it is done now, then nothing changes and no one is told
- [x] Given the tech has another job at this time, then 409 `tech_busy` with its id and nothing changes; with `allowOverlap` it is saved
- [x] Given a job that is not accepted, then 409 `illegal_status_change`
- [x] Given another tech holds the job now than the one sent, then 409 `job_tech_changed` and nothing changes
- [x] Given a tech, when they ask for another tech's job, then 404; another business's job, 404
- [x] Given neither `job.update_status` nor both `job.create` and `job.view_all`, then 403
- [x] Given a real database, when a tech does their job now, then their schedule has it today

## Today on the phone, owner

- [x] Given Carlos is on a job and has another one due now, then it is under Rest of today as "Due now, Carlos"
- [x] Given a due job that is late, not closed or the one its tech is on, then it is not listed twice
- [x] Given a tech who left the job they reached open and set off to another one, then its row says "Arrived, Dani", also with no time set
- [x] Given jobs after today, then Coming up lists each as "Tomorrow, 1:30 PM, Carlos" or "Tue, Dec 29, 1:30 PM, Carlos"; past the listed ones "2 more"
- [x] Given none, then there is no Coming up card
- [x] Given a job later today or after it, then its row has Do it now; without the rights to it there is no button
- [x] Given a due job, then its row has no Do it now

## Today on the phone, tech

- [x] Given jobs tomorrow and on Monday, then the first is the next job, and the other is under Coming up
- [x] Given a next job of another day, then it has Do it now
- [x] Given a business with a board, then its jobs are not under the tech's own Coming up

## The dialog

- [x] Given Do it now is pressed, then the dialog names the planned day and time and, when someone else has the job, that they will be told; nothing is sent yet
- [x] Given Do it now in the dialog, then one call goes out, the dialog closes, and Today, the schedule, the calendar and Jobs are read again
- [x] Given `tech_busy`, then the dialog says the tech (or you) has another job now, and Do it anyway sends it with `allowOverlap`
- [x] Given no network or another failure, then the dialog stays with the words, and nothing is kept to send later
- [x] Given the job moved on or has another tech, then the words say so and Today is read again
- [x] Given its dialog is open, when the lists are read again, then the job asked about stays the same
- [x] Given Keep the time, then nothing is sent

## Web

- [x] Given jobs after today, then Coming up shows under the schedule with the same rows; given none, no card
- [x] Given a job later today or after it, then its row has Do it now
- [x] Given a row is pressed, then the job opens beside Today
- [x] Given Do it now, then the dialog works as on the phone

## Seen by eye

- [x] Phone and web pictures in the PR, also at 320 wide

## Out of scope

- Do it now on the job pages (the job page thread owns them) and offline
- A tech's job more than 6 days away: the schedule they read has 7 days. (B765)
