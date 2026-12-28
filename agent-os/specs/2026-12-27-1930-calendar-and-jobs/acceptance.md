# Acceptance

## Jobs

- [x] A1 Today's jobs are split into Now (on the way, arrived), Still to do today and Done today ("Done or canceled today" when one was canceled), in this order, each by time, with its own count and money
- [x] A2 A job that needs you is only in Needs you
- [x] A3 Not all of today is read: one group, as before
- [x] A4 Done today is closed when there is anything else to show and nothing is narrowed; a press opens and closes it
- [x] A5 "Accepted" is not said in Still to do today, nor "Done" in Done today; Canceled, On the way and Arrived are
- [x] A6 A tech's own list: Now, Today, Tomorrow, later days soonest first, each with the address; then Done today, Yesterday and before
- [x] A7 The days ahead are not all read: a tech's list stays one, newest first
- [x] A8 A tech's open job of a day before says it is not closed; in Now it also says its day
- [x] A9 A tech's count and money show only over a narrowed list, as the owner's

## Calendar days

- [x] B1 The strip and the Week start today and show seven days; on a Sunday, Monday is there
- [x] B2 The arrows move seven days; Today comes back to today
- [x] B3 A press on a day keeps the seven days

## Phone calendar

- [x] C1 Today: finished jobs are one line over the now line, "5 done"; a press shows them
- [x] C2 Another day, or a day with only finished jobs, shows them all
- [x] C3 A card says the customer, the job type and the street and city; On the way, Arrived, late and Canceled are said, Accepted is not
- [x] C4 Add a job at the end of a day that is not over opens New job then, with the picked tech; only with `job.create`

## Web calendar

- [x] D1 Overlapping jobs share the column; it grows by one lane with each, 32 px for the second
- [x] D2 Needs a tech and three techs, one with two overlapping jobs, fit 1280 px with the menu open
- [x] D3 The Week's seven days fit 1280 px
- [x] D4 Under 600 px the Day and the Week are lists by time, finished ones in one line; the Week has chips to pick a tech
- [x] D5 The first day is the business's today, also when the browser is in another time zone

## The techs' hours (second round, with the `impeccable` skill)

- [x] E1 In place of the tech chips, the phone calendar and the web Day under 600 px have a line of hours per tech: a bar per job, the time now across them, jobs with no tech on the first line
- [x] E2 A press on a tech lists their jobs; a second press, or Everyone, brings all back. The pick stays when the day changes
- [x] E3 A canceled job is no bar. With one person and no open job, or no job that day, there are no lines
- [x] E4 8 AM to 6 PM, wider when a job or the time now is outside. More than six lines: the rest wait for a press
- [x] E5 Add a job starts at the picked tech's first free hour, also under the web's list of a day under 600 px

## Everything once

- [x] F1 The customer stands out, the job type is quiet beside it on one line; with large text nothing is cut
- [x] F2 Web Jobs: a row says its day only in Needs you, and no longer "Quote"; a card under 900 px still says a day that is not today
- [x] F3 Web Day: an accepted job has no status words
- [x] F4 A search or a filter always shows what it found, also in Done today
- [x] F5 Under 600 px the web's Jobs has no Import: it needs a file and a table
