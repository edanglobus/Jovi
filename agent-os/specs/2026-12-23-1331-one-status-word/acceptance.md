# Acceptance: one word per job status, and no "late" before the start

Words, dots and places: `shape.md`. The Status words lines of `2026-12-23-0651-calendar-customers` are
covered here.

## Shared list (B481)

- [ ] Given each of the seven statuses, when `statusWord` and `statusTexts` are read, then the word is Needs a tech (new, offered), Accepted, On the way, Arrived, Done or Canceled
- [ ] Given each status, when `statusDot` is read, then the tone is warning, neutral, info, info, success or error, and only On the way is hollow
- [ ] Given both apps' `en.ts`, when a test reads them, then every `status.*` word of the shared list is the shared one, and no other key of a job's status says Unassigned, Scheduled, Working, On site or Sent to techs
- [ ] Given a hollow Badge, when it shows on web or phone, then its dot is a ring in the tone's color

## Web (B481)

- [ ] Given a job in each status, when the Jobs table, the job panel, a customer's drawer and a tech's drawer show it, then each has its shared word and dot
- [ ] Given an offered job, when its panel is open, then the head says Needs a tech and the banner says how many techs were asked
- [ ] Given accepted, on the way and arrived jobs, when Today's schedule shows, then they say Accepted, On the way and Arrived
- [ ] Given a job with no tech in Today's Needs you, when it shows, then its line says Needs a tech, with "offered to 2 techs" beside it when 2 were asked
- [ ] Given the calendar, when Day or Week shows, then the column and line of jobs with no tech say Needs a tech and the legend has the shared words
- [ ] Given an offered job, when the assign drawer opens, then its line says Needs a tech and "offered to 2"
- [ ] Given the In progress view, when it is picked, then the table asks for `on_the_way` and `arrived` only
- [ ] Given a job that lost its tech and is done, when its history shows, then it says "Needs a tech again" and "Done"
- [ ] Given a tech with open jobs, when the owner turns them off, then the dialog says the jobs will need a tech again

## Phone (B481)

- [ ] Given a taken job in each status, when the Today board and its job actions show it, then it has the shared word, under "With a tech"
- [ ] Given a job with no tech, when the Today board shows it, then its card says Needs a tech and how long it waits, and "Offered to 2 techs" stays a note
- [ ] Given a new, an offered and an arrived job, when the owner's job opens, then it says Needs a tech, Needs a tech and Arrived
- [ ] Given a job a tech gave back, when the owner's job opens, then the status says Needs a tech and the banner says who gave it back
- [ ] Given the calendar, when it shows, then the column with no tech says Needs a tech and the legend has the shared words
- [ ] Given a customer's open job, when the customer card shows it, then it has the job's own word and dot, never Open
- [ ] Given accepted, on the way and arrived jobs, when the tech's schedule shows, then they say Accepted, On the way and Arrived
- [ ] Given a done job, when its timeline shows, then the last line says Done, or "Done · receipt sent" when the receipt went out

## API (B481)

- [ ] Given jobs in each status, when they are exported to Excel, then the Status column has the shared words

## Not late before the start (B482)

- [ ] Given a job on the way for 4 h 46 min whose start is later, when `lateNote` is read, then it says on the way since the tech left
- [ ] Given the same job once its start has passed, when `lateNote` is read with the old or a new `lateSince`, then it says late, counted from the start
- [ ] Given an accepted job 15 minutes past its start, when `lateNote` is read, then it says late from the start; given `lateSince` null, then nothing
- [ ] Given a job on the way for 4 h 46 min whose start is later, when the web Jobs table shows it, then When says "On the way for 4 h 46 min", not in red, in the wide and the short line
- [ ] Given the same job in Today's Needs you, when it shows, then the line says "Mike · On the way for 4 h 46 min"
- [ ] Given a late job, when the Jobs table shows it, then the status word stays and "40 min late" is a red note in When
- [ ] Given a job on the way for over 60 minutes before its start, when Jobs or Today shows, then it stays in Needs you with its Call button

## Permissions

- [ ] No access changes: no route, permission or field of an answer is new or different

## Out of scope

- The new calendars and phone Jobs, and a late note on the phone (B504, B505, B506)
- When the API counts a job as late or as needing the owner
- The names of the Open and Closed filters, notices and the evening push
