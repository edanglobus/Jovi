# Acceptance: web Today to v4

Each line becomes one test with the same words.

## Header and the day in one line

- [ ] Given a board, then the title is "Good morning" before 12:00, "Good afternoon" before 17:00 and "Good evening" after, by the business time zone, with no name
- [ ] Given a board, then the subtitle is the board's own day: "Tuesday, December 22. Here is your day."
- [ ] Given no board yet, or a failed first read, then the title is "Today"
- [ ] Given totals, then one card shows Jobs today with done and in progress, Booked with its job count, Collected (`revenueCents`) with the jobs done today, and Techs owe you with the settle-up day
- [ ] Given today is the settle-up day, then the line says "Settle-up day is today"
- [ ] Given `techsOweCents` is null, then Techs owe you is not shown; given 0, then it shows $0.00

## Needs you

- [ ] Given rows of all five reasons, then they show in the API's order, each with its title, line and one button, as the table in `shape.md`
- [ ] Given a late job, then the line says who and how long ("Mike is 41 min late") and Call is a `tel:` link; given no phone, then the row has no button
- [ ] Given a no tech job of today, then its line has its time; of another day, its day too; with no set time, how long it waits
- [ ] Given a no tech job that is urgent or offered to 2 techs, then its line says so
- [ ] Given a no tech job, when Assign is pressed, then the Assign drawer opens on Today with the techs free at its time
- [ ] Given a no tech job of another day, when Assign is pressed, then the drawer opens for it too
- [ ] Given the drawer, when a tech is assigned, then one call goes out, the drawer closes and Today is read again at once
- [ ] Given the picked tech is busy, then the Tech busy check shows, and only "anyway" sends `allowOverlap`
- [ ] Given the job can't be read, then the drawer's place says the job couldn't open, with Try again
- [ ] Given jobs not closed, then the title counts them, the line says since when and names the tech only when there is one, and Review goes to `/jobs`
- [ ] Given a question, when Review is pressed, then `/money?questions=open` opens with the questions drawer open
- [ ] Given a balance below zero, then the row says "Dani owes $310.00"; above zero, "You owe Dani $310.00"; with jobs since the last settle-up, or no date when there was none
- [ ] Given a balance row, when Settle up is pressed, then `/money?settle=<techId>` opens that tech's confirm step and nothing is sent
- [ ] Given no rows, then the card says "Nothing needs you right now"
- [ ] Given `needsYouCount` above the listed rows, then a last line says how many more

## Money opens by URL

- [ ] Given `settle` with a tech not in the balances or even, then no confirm step opens; given a value that is not a uuid, then it is dropped
- [ ] Given a drawer opened by the URL, when it closes, then the URL is `/money` and it does not open again

## Your techs

- [ ] Given a tech with a job now, then the line is "At", "On the way to" or "Due at" (arrived, on the way, accepted) with the customer and job type
- [ ] Given a free tech, then the line is "Free until 1:30 PM", or "Free now" with no next job
- [ ] Given a tech who is not available and has no job now, then the line is "Not taking jobs", never free
- [ ] Given a phone, then Call is a `tel:` link named with the tech; given none, then no Call
- [ ] Given no techs, then the card says "No techs yet" with a link to `/team`

## Today's schedule

- [ ] Given today's jobs, then they show by start with time, customer, job type and tech, status word and price
- [ ] Given each status, then the word is Needs a tech, Scheduled, In progress or Done
- [ ] Given a done job, then its price is the paid amount; an open one, its quoted price; none set, no price
- [ ] Given a job with no customer name, then its job type and number show; given a removed tech, "Removed person"
- [ ] Given no jobs today, then the card says "No jobs today", and Open calendar still goes to `/calendar`
- [ ] Given the calendar read fails, then only this card says so, with Try again; the rest of the page stays

## States and layout

- [ ] Given a business with no job at all and `job.create`, then the page shows "No jobs yet" and "Create your first job", as before
- [ ] Given a quiet day in a business with jobs, or a failed any-job check, then the page shows with its calm lines
- [ ] Given a job change, a slow poll, offline, a failed reload or lost access, then the page behaves as before, the schedule too
- [ ] Given a wide window, then Needs you and Your techs are side by side; given 390 px, then one under the other with nothing cut off

## Permissions

- [ ] Given no `job.assign`, then no Assign button; no `settlement.manage`, then no Settle up button
- [ ] Given Money's business is not the one Today shows, then question and balance rows have no button
- [ ] Given the business changes while a drawer is open, then it closes and nothing of the first business shows
- [ ] Given no business with `job.view_all`, then the no access state shows, as before

## Out of scope

- Today / Week / Month switch: the board answers today only (`needs-edan`, see `shape.md`)
- A name in the greeting (issue 641)
- Closing a tech's job from the web, and a URL that opens one job
- Get started card (B330), Money's v4 look (B347), the drawers' v4 look (B374), New job's place
- Live refresh for questions and settle-ups (B375 follow-up): they come with the next read
