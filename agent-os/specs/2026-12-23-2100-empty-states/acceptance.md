# Acceptance: empty states

## Web Calendar (B558)

- [x] Given a day with no jobs, when Day shows, then the hours, Needs a tech and every tech's column are there, and each head says "No jobs"
- [x] Given a week with no jobs, when Week shows, then the seven days and a row per tech are there, and a day's head opens that day
- [x] Given a day with no jobs, when a free time is pressed, then New job opens with that time and tech
- [x] Given a day or week with no jobs and a time ahead, when it shows, then a note says "Nothing booked yet" and how to add a job
- [x] Given a past day or week with no jobs, or no `job.create`, when it shows, then the grid shows with no note
- [x] Given a day with a job, when it shows, then there is no note

## Web Today, Jobs, Money (B559)

- [x] Given no jobs today, when Today shows, then the four numbers, Needs you, Your techs and the schedule are all there, with the numbers at zero
- [x] Given no jobs today, when the schedule shows, then it says "No jobs today" and shows the hours of the day; for a business with no job at all it says "Your first job goes here" with New job
- [x] Given a business with no jobs, when Jobs shows, then the table's heads are there, the first row says "Your first job goes here" with New job, and the mascot is there once
- [x] Given no `job.create`, when Jobs is empty, then the first row has no button
- [x] Given a search or filter with no match, when Jobs shows, then search, filters and heads stay, it says "No jobs match these filters", and Clear filters clears both
- [x] Given nothing owed, when Money shows, then both sides say $0.00 and the table's first row says where balances will show
- [x] Given no settle-ups, when Money shows, then the history says where the first one is saved
- [x] Given outline rows, when a screen reader reads the page, then it hears nothing of them, and they do not move

## Web Customers, Insights, Team (B560)

- [x] Given no customers, when Customers shows, then the heads are there and the first row says "Your first customer shows here" with New job
- [x] Given no customer matches a search, when Customers shows, then search and heads stay, with one button that clears the search
- [x] Given fewer than ten closed jobs, when Insights shows, then it says what was kept, how many of ten jobs are closed, and which cards will come
- [x] Given only the owner, when Team shows, then the owner's row is there and the next row invites the first tech
- [x] Given a waiting invite and no tech, when Team shows, then that row is not there: the next step is done

## Phone Jobs, Money (B561)

- [x] Given no jobs, when Jobs shows, then the first row says "Your first job goes here" with New job, outline rows follow, and the mascot is there once
- [x] Given a search or chip with no match, when Jobs shows, then search and chips stay, with one button that clears them
- [x] Given nothing owed, when Money shows, then it says $0 and where each tech's balance will show
