# Acceptance: web Today to v4

Each line becomes one test with the same words.

## Header and the day in one line

- [x] Given a board, then the title is "Good morning" before 12:00, "Good afternoon" before 17:00 and "Good evening" after, by the business time zone, with no name
- [x] Given a board, then the subtitle is the board's own day: "Tuesday, December 22. Here is your day."
- [x] Given no board yet, or a failed first read, then the title is "Today"
- [x] Given totals, then one card shows Jobs today with done and in progress, Booked with its job count, Collected (`revenueCents`) with the jobs done today, and Techs owe you with the settle-up day
- [x] Given today is the settle-up day, then the line says "Settle-up day is today"
- [x] Given `techsOweCents` is null, then Techs owe you is not shown; given 0, then it shows $0.00

## Needs you

- [x] Given rows of all five reasons, then they show in the API's order, each with its title, line and one button, as the table in `shape.md`
- [x] Given a late job, then the line says who and how long ("Mike is 41 min late") and Call is a `tel:` link; given no phone, then the row has no button
- [x] Given a no tech job of today, then its line has its time; of another day, its day too; with no set time, how long it waits
- [x] Given a no tech job that is urgent or offered to 2 techs, then its line says so
- [x] Given a no tech job, when Assign is pressed, then the Assign drawer opens on Today with the techs free at its time
- [x] Given a no tech job of another day, when Assign is pressed, then the drawer opens for it too
- [x] Given the drawer, when a tech is assigned, then one call goes out, the drawer closes and Today is read again at once
- [x] Given the picked tech is busy, then the Tech busy check shows, and only "anyway" sends `allowOverlap`
- [x] Given the job can't be read, then the drawer's place says the job couldn't open, with Try again
- [x] Given jobs not closed, then the title counts them, the line says since when and names the tech only when there is one, and Review goes to `/jobs`
- [x] Given a question, when Review is pressed, then `/money?questions=open` opens with the questions drawer open
- [x] Given a balance below zero, then the row says "Dani owes $310.00"; above zero, "You owe Dani $310.00"; with jobs since the last settle-up, or no date when there was none
- [x] Given a balance row, when Settle up is pressed, then `/money?settle=<techId>` opens that tech's confirm step and nothing is sent
- [x] Given rows with the same button, then each button's name also has its row's title
- [x] Given no rows, then the card says "Nothing needs you right now"
- [x] Given `needsYouCount` above the listed rows, then a last line says how many more

## Money opens by URL

- [x] Given `settle` with a tech not in the balances or even, then no confirm step opens; given a value that is not a uuid, then it is dropped; given a `business` that is not a uuid, then `settle` and `questions` are dropped too
- [x] Given balances or questions held from before, when the URL opens a drawer, then it waits for the fresh read and shows its numbers, also when that read is paused (opened offline, or the tab hidden before a retry)
- [x] Given no `settlement.manage`, when `/money?settle=<techId>` opens, then nothing opens and nothing is sent
- [x] Given a URL that names a business, then it opens only when Money shows that business
- [x] Given a drawer opened by the URL, when it closes, then the URL is `/money` and it does not open again

## Your techs

- [x] Given a tech with a job now, then the line is "At", "On the way to" or "Due at" (arrived, on the way, accepted) with the customer and job type
- [x] Given a free tech, then the line is "Free until 1:30 PM", or "Free now" with no next job
- [x] Given a tech who is not available and has no job now, then the line is "Not taking jobs", never free
- [x] Given a phone, then Call is a `tel:` link named with the tech; given none, then no Call
- [x] Given no techs, then the card says "No techs yet" with a link to `/team`

## Today's schedule

- [x] Given today's jobs, then they show by start with time, customer, job type and tech, status word and price
- [x] Given each status, then the word is Needs a tech, Scheduled, In progress or Done
- [x] Given a done job, then its price is the paid amount; an open one, its quoted price; none set, no price
- [x] Given a job with no customer name, then its job type and number show; given a removed tech (the calendar answers an empty name), "Removed person", in Needs you, Your techs and the calendar too
- [x] Given no jobs today, then the card says "No jobs today", and Open calendar still goes to `/calendar`
- [x] Given the calendar read fails, then only this card says so, with Try again; the rest of the page stays
- [x] Given a held schedule, when only its reload fails, then the page and the schedule stay under the "Couldn't refresh" banner

## States and layout

- [x] Given a business with no job at all and `job.create`, then the page shows "No jobs yet" and "Create your first job", as before
- [x] Given a quiet day in a business with jobs, or a failed any-job check, then the page shows with its calm lines
- [x] Given a job change, a slow poll, offline, a failed reload or lost access, then the page behaves as before, the schedule too
- [x] Given a wide window, then Needs you and Your techs are side by side; given 390 px, then one under the other with nothing cut off

## Permissions

- [x] Given no `job.assign`, then no Assign button; no `settlement.manage`, then no Settle up button
- [x] Given Money's business is not the one Today shows, then question and balance rows have no button
- [x] Given the business changes while a drawer is open, then it closes and nothing of the first business shows
- [x] Given no business with `job.view_all`, then the no access state shows, as before

## Out of scope

- Today / Week / Month switch: the board answers today only (`needs-edan`, see `shape.md`)
- A name in the greeting (issue 641)
- Closing a tech's job from the web, and a URL that opens one job
- Get started card (B330), Money's v4 look (B347), the drawers' v4 look (B374), New job's place
- Live refresh for questions and settle-ups (B375 follow-up): they come with the next read
