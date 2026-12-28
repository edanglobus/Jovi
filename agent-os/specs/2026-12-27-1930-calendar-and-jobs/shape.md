# A calendar and a Jobs list that start with what is still to do

Edan, 2026-12-27, while testing the live version: "Fix also the calendar and the Job section make
better ux", "And ui". Seen with a made-up day of 14 jobs and 3 techs, as owner and tech, on the phone app
and the web, and on the web in a phone's window.

## What got in the way

- Finished jobs are over the ones still to do, in Jobs and in the phone calendar: at noon the first
  screen is only finished work
- Calendar days run Monday to Sunday, so on a Sunday tomorrow is not there
- Web: two overlapping jobs double a tech's column, and the last tech leaves the screen. The Week cuts
  its last day the same way
- Web on a phone: a grid as wide as a computer, one column shows
- A tech's Jobs starts with the job furthest away, and says no address

## What we do

1. **Jobs, owner**: Needs you, Now, Still to do today, Done today, then the days as before. Done today is
   one line that opens. "Accepted" and "Done" are not repeated where the group says it
2. **Jobs, tech**: Now, Today, Tomorrow and the days ahead, soonest first, with the address; then Done
   today and the days before
3. **Calendar days**: seven days from today, on both apps. The arrows move by seven; Today comes back
4. **Phone calendar**: finished jobs that started before now are one line that opens. A card says the street, and a
   status only when it says something. Add a job at the end of the day
5. **Web Day**: overlapping jobs share their tech's column. Needs a tech and three techs fit 1280 px
6. **Web Week**: seven days fit 1280 px
7. **Web under 600 px**: the day or the seven days as a list

## Second round, with the `impeccable` skill

- **Who**: an owner with a customer on the phone. **Question**: who is free, and when. **One action**: add
  or assign the job. **Must not change**: the approved look, the job cards' place, what a press opens
- Three ways were drawn: chips with a count (says how many, not when), a small grid like the web's (one tech
  fits a phone), and a line of hours per tech. The line won: the free time is what you see
- 8. **The techs' hours** over the list, on the phone and the web Day under 600 px. A tech is picked there
- 9. **Everything once**: the customer is the strong word, the job type the calm one. The day, "Quote" and
     "Accepted" go where the band, the price or the block already says it

## Not in this

- No change to the API: it already gives any seven days, and today's group whole
- When today's jobs are not all read yet (more than a page), the group stays one, so no count is wrong
- Moving a job by dragging; a calendar for a tech (their Jobs tab and My schedule are by day now)
