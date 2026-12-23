# Acceptance: web Calendar to v4

Each line becomes one test with the same words.

## Day

- [ ] Given today, when Day opens, then Needs a tech is the first column and each tech has one with their number of jobs and free now, free until or busy until
- [ ] Given a tech whose job now is past its length, then the head says busy now; given one who takes no jobs, then not taking jobs
- [ ] Given Today's read fails, when Day shows, then the heads show only the number of jobs
- [ ] Given another day, when Day opens, then the heads show only the number of jobs and Today's read is not asked
- [ ] Given a late job, when Day shows, then its block says how late and has Call; with no phone there is no button
- [ ] Given a tech on the way long before the start, when Day shows, then the block says for how long and never late
- [ ] Given a job with no tech that starts today, when Day shows, then its block says in how many minutes; on another day it says Needs a tech
- [ ] Given a job of an hour or less, when Day shows, then its status is on the first line; given a longer one, then under the job
- [ ] Given two short jobs one after the other, when Day shows, then they sit side by side and nothing is cut off
- [ ] Given an urgent job offered to 2 techs, when Day shows, then its block says both beside the status
- [ ] Given a canceled job, when Day shows, then it is there as Canceled with no button, and one with no tech is not said to need a tech
- [ ] Given a job with no customer name, when Day shows, then the job type is its title
- [ ] Given a job at 6:30 AM, when Day shows, then the hours start at 6 AM; without it they run 8 AM to 8 PM
- [ ] Given today, when Day shows, then the now line has the time and is behind the blocks; another day has none

## Assign and move

- [ ] Given a job with no tech, when Assign is pressed, then who is free shows and picking one assigns it
- [ ] Given a job a tech holds, when Move is pressed in Day or Week, then the Move drawer opens and picking another tech moves it
- [ ] Given no `job.assign`, when the calendar shows, then no block has Assign or Move

The other lines of `../2026-12-15-2050-web-calendar-assign/` stand; only what opens the drawer changes.

## Week

- [ ] Given Week, when it shows, then each tech is a row with their number of jobs, Needs a tech on top, and days run Monday to Sunday
- [ ] Given a job at 11:30 PM business time, when Week shows, then it is under that day and not the UTC one
- [ ] Given a late job, when Week shows, then its card has the time and "late"
- [ ] Given Week, when it shows, then under it the six status words say what each dot means
- [ ] Given a day head, when it is pressed, then that day opens in Day

## Header and toolbar

- [ ] Given today, when Day shows, then the line under the title counts the jobs, those that need a tech and those that are late
- [ ] Given another day or a week, when it shows, then the line has no "today" and Week says "this week" only for this week
- [ ] Given Day or Week, when an arrow is pressed, then the day or week before or after is asked
- [ ] Given another day or week, when Today or This week is pressed, then the business's today is asked; already there, the button is off
- [ ] Given a week across two months, when Week shows, then the title names both

## Side panel

- [ ] Given a click on a job in Day or Week, when it opens, then it is in the side panel and the calendar stays
- [ ] Given the panel is open, when another job is pressed, then the panel shows that one
- [ ] Given an action in the panel, when it lands, then the calendar is read again at once
- [ ] Given a slow or failed read of the job, when it is pressed, then the panel says so and Try again reads it again
- [ ] Given an assign from the panel that fails after it closed, when it lands, then a banner names the job
- [ ] Given the panel is open, when the shown business changes, then it closes

## States

- [ ] Given a day or week with no jobs, when it shows, then the page says so and offers New job; another week offers This week too
- [ ] Given a slow answer, when nothing is held yet, then the page says it is loading and the toolbar stays
- [ ] Given an error, when nothing is held, then the page says so with Try again and the toolbar stays
- [ ] Given a held calendar, when a reload fails or the browser is offline, then a banner shows above it

## Permissions

- [ ] Given a 403 or 404 after a day was held, when it lands, then no job, tech name or open panel stays on screen
- [ ] Given a person with no business giving `job.view_all`, when the page opens, then it says so and asks nothing
- [ ] Given two businesses, when the calendar opens, then every read asks the first one by id

## Out of scope

- New job from an empty slot on the web (`shape.md`), drag to move a job, month view
- Assign, Move and Tech busy in the side panel's look (B470)
