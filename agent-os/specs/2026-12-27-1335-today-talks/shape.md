# Shape: Today talks to you (B864)

Edan, 2026-12-27: make the app "unique", with "personal and human touches". Edan picked all four ideas
shown (this is idea 1) and asked to try for the release of the same day. Pictures: `design/`-to-be,
now in the project files (`human-touches-1227/1-today-talks-to-you.png`); Figma follows the build
this time (coordinator, from Edan's go).

Today, on the phone, is the first thing everyone sees, and says "Today". The web already greets.

## What changes (phone only)

- **Title**: "Morning, Sam" from 5:00, "Afternoon" from 12:00, "Evening" from 17:00, "Hi" from 22:00
  until 5:00 (someone on a night shift has no "good night"). The phone's own clock. Without a name,
  or before it is read, only the first word
- **An owner's line** also says what matters first: "9 jobs, $1,740 booked. 3 still need a tech.
  First: Lucy Hart, 9:02 AM."
- **A tech with nothing left today** sees "Nothing waiting right now" with what they earned today and
  how many jobs, in place of an empty next job. A next job on a later day stays under it
- **A tech always sees "Done today"**: each job they closed today with its time and pay, and the sum
  (Edan: "I like that the today will show the job the user done and how much he did")

## Decisions

- **The day never ends by itself** (Edan: "how do you know the tech finish the day, usually its 24/7").
  No "day's done", no "see you tomorrow". A new job simply takes the place
- **A new day starts at $0** (Edan: "new day we put 0$ in the day"), at midnight in each business's
  time zone, also in the middle of a night's work. No shift logic
- The numbers are My week's (`getOwnWeek`), the same read as Money. No new route, no SQL
- A read that fails or is old shows no amount: the next job card stays as before. Never a part of a sum
- Someone with a board (an owner who also works) sees no earned card: the board is their day
- The mascot stays where it is (the street): one per screen
