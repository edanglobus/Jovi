# Acceptance: phone calendar in the new look (B506)

Each line becomes one test with the same words. (P) = from `../2026-12-23-0651-calendar-customers/acceptance.md`, "Phone calendar".

## Way in

- [x] Given Jobs, when the calendar button is pressed, then today opens with a count under each day of the week (P)
- [x] Given the calendar, when "‹ Jobs" is pressed, then Jobs shows again
- [x] Given Today, then it has no List / Calendar switch

## More than one business

- [x] Given `job.view_all` in two or more businesses, then a row of business chips is above the week strip, the first one picked
- [x] Given one business, then there is no row of business chips
- [x] Given another business is picked, then that business's week is read and the tech filter is Everyone again
- [x] Given a refused, failed or loading week of one business, then the business chips stay, so another can be picked

## Week strip and title

- [x] Given a week, then the strip has Monday to Sunday with each day's count, and nothing under a day with no jobs
- [x] Given a day, then the title is its weekday and the line says "December 22, 5 jobs", "1 job" or "no jobs"
- [x] Given another day of the week, when it is pressed, then its jobs show and nothing new is asked
- [x] Given the arrows, when pressed, then the same weekday a week back or ahead shows, and that week is asked from its Monday
- [x] Given a job at 11:30 PM business time, then it is on that business day, also when UTC or the phone has the next one
- [x] Given a day in the strip, then it is read with its full date, "today" when it is, its count, and if it is the day shown

## Filter by tech

- [x] Given a tech is picked, when the day shows, then only their jobs show; Everyone brings all back (P)
- [x] Given the chips, then each tech has the count of that day's jobs, and only the name at 0
- [x] Given a tech is picked, then the title and the strip count only their jobs, and the chips keep every tech's count
- [x] Given a picked tech, when another day or week shows, then they stay picked; no longer in the answer, Everyone is on

## The day as a list

- [x] Given today, when the list shows, then the now line sits between past and coming jobs; other days have none (P)
- [x] Given today with every job past, or none yet started, then the now line is last, or first
- [x] Given jobs of a day, then they are by start time, each with its time and AM or PM in the business time zone
- [x] Given a late job, then the line says "On the way, 40 min late" as an error; on the way before its start, how long, and not late
- [x] Given any other job, then the line says the job type and the status word
- [x] Given a done or canceled job, then its card is gray, and a canceled one has a red dot
- [x] Given a job without a customer name, then the job type is its name, with the address in the line when there is one
- [x] Given a job of an erased tech, then the tech is "Removed person"
- [x] Given a job with no tech, when Assign is pressed, then the "Who should take it?" sheet opens (P)
- [x] Given two jobs with no tech, then each Assign is read with the job it is about
- [x] Given a card, when pressed, then the job opens as it does from Jobs; a job that opens nothing there is no button

## A day with no jobs

- [x] Given a day with no jobs, then the strip, the techs and the hours 8 AM to 8 PM stay, with "Nothing booked yet" and "Press a free time to add a job there."
- [x] Given a free hour ahead, when pressed, then New job opens in this business at that hour of that day, business time
- [x] Given a tech is picked, when a free hour is pressed, then New job has that tech; with Everyone it has none
- [x] Given today, then an hour that already started can't be pressed
- [x] Given a past day with no jobs, then there is no note and no hour to press
- [x] Given a day with only a canceled job, then its card shows and not the empty day

## States

- [x] Given the first read, a failed one or no internet, then the strip stays and loading, Try again or the offline words show
- [x] Given a held week, when a reload fails, then it stays with a line that it is from before
- [x] Given a read that is refused (403, 404 or `no_business`), then no customer, tech or count stays on screen, also after a next read with no answer, and it stops asking
- [x] Given the screen or the app comes to the front, then the week is read again; in front every 15 s, in the back not at all
- [x] Given the phone is in another week than the business, when the first answer is the phone's week, then the page is still loading, not an empty day

## Permissions

- [x] Given a tech without `job.view_all`, then Jobs has no calendar button, and `/calendar` asks nothing and says there is no access
- [x] Given `job.view_all` in business B only, then the calendar asks for B and never for A
- [x] Given no `job.assign`, then no card has Assign, and a pressed hour sends no tech
- [x] Given no `job.create`, then an empty day has no note and no hour to press

## Out of scope

- The app's own business picker (B41), Customers on Me (B507), Today (B352), month view
- A job's length and end time: a card shows only its start, so "right time and length" (v0-acceptance) is met here for the time only
- Empty hours between jobs on a day that has jobs: a follow-up backlog row
