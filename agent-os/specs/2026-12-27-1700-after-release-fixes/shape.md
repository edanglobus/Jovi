# Shape: three finds after the release (B881 to B883)

Edan, 2026-12-27, on the live version:

1. "When i chose a back ground in the web on mobile i dont see it fully"
2. "The owner is not a tech that you can call"
3. "When i closed a job that got late i want that the time of close will be the time the job was closed not opened"

And: "Make surre the background also good on the ios".

## What was wrong

- **Backgrounds**: under 600 px the web hid the drawing. On the phone the day's greeting (B863) took the room beside the title, so only the sky was left, with a hard edge
- **Call**: the phone of whoever has the job was sent to every owner, also to the owner who has it
- **Closed time**: a done job stood at its planned time, unless it was done on an earlier day (B627)

## Decisions

- No room beside the words: the drawing stands under them, over the full width, and the page makes room for it. This changes "the first card starts at the same place as on Clean" of `2026-12-26-1800-more-backgrounds`: it is now true only where the drawing fits beside the words
- The API leaves out the caller's own phone (`own-phone.ts`), so no app can show Call to oneself, old phone builds included. The Insights pages read the phone from the team, so they check it themselves. `dispatch.end_links_of` still needs the real phone, so the SQL function stays
- A done job stands at its close everywhere: lists, filters by day, day groups, totals, calendar, the customer's last job. "Originally Dec 27" only when that was another business day, so an ordinary day is not full of it. A job for now has no planned day
- In the calendar a done job's block **ends** at its close: the work was before it, and a block after the "now" line would look like work to come
- Weekday and hour filters stay on the planned time: they ask when work is booked
- An imported job keeps only its day
- A canceled job stays at its planned time: nobody did it
