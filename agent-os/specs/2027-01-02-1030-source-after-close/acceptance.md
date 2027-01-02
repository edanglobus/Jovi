# Acceptance: the source of a job, while closing it and after

## The door

- [x] Given a job in any state, when the owner sets its source, then it is saved, and the money, the steps and the rest stay as they were
- [x] Given a source, when null is sent, then it is cleared; when the same one is sent, then nothing is written
- [x] Given a tech, when they set the source of their own job, open or just closed, then it is saved
- [x] Given a done job, when its source changes, then the owner's numbers by source count it there
- [x] Given a word that is not in the list, then 400 from the API and nothing is saved

## Permissions

- [x] Given a tech, when they ask for another tech's job, then they get 404
- [x] Given another business, a person who left, a deleted job, or a job from a file, then 404
- [x] Given a copy of a passed job, then 409 `passed_job`

## Closing, phone and web

- [x] Given the one question or the full form, when a source is picked, then it is saved and the row says it, and the close goes without it
- [x] Given nothing is picked, then the job closes as before
- [x] Given the save fails, then the row says so, keeps what was there, and the job can still be closed

## A closed job, phone and web

- [x] Given a done or canceled job, when the owner opens it, then "Came from" has Add, or Edit when there is one, and the pick is saved
- [x] Given a person without `job.close` or `job.view_all`, then the source shows only when there is one, with no button

## Out of scope

- An own list of sources and their cost (B981 to B983)
