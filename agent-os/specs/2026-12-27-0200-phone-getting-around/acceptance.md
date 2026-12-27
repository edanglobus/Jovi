# Acceptance: getting around the phone app

## Jobs with no team (B822)

- [x] Given someone in no business, when Jobs opens, then it shows Join a team with "Paste an invite link", which opens `/join?paste=1`
- [x] Given nobody is signed in, then Jobs shows nothing

## Today while it loads (B821)

- [x] Given a board not read yet, then Needs you and Your techs show with gray rows, and a screen reader hears one line, "Loading today's jobs…"
- [x] Given a tech's day not read yet, then Next job shows with gray rows and is read as "Loading your jobs…"
- [x] Given one part that can't load, then it says so in its own place with one Try again
- [x] Given two or more parts that can't load, then one note says so with one Try again, no other Try again shows, and the parts that did load still show
- [x] Given that note, when Try again is pressed, then every part that failed is asked again, and no other
- [x] Given no connection, then that note says there is no connection

## One way back (B820)

- [x] Given a page opened from a tab, then Back has that tab's name and goes back
- [x] Given a page opened from another page, then Back has that page's name
- [x] Given a page opened from one with no fixed name, then Back says "Back"
- [x] Given a page inside its own stack (Notifications), then Back has the name of the page the stack was opened from
- [x] Given a page with nothing behind it, then Back has its parent's name and opens it
- [x] Given History, a month, Settle-ups, One settle-up, My settle-ups, a tech's balance, Question a line, Past job, Job types or Help, in every state, then it has the shared header with a title and no boxed back button
- [x] Given a tech's balance, then the title is the tech's name and the card says "Owes you", "You owe" or "All settled"; a removed person is "Removed person"
- [x] Given an owner who may read the settle-up day, then a tech's balance has "Settle-up day is Friday" under the name

## A bell and a count (B823)

- [ ] Given 4 unread notices, then Today has a bell read as "Notifications, 4 new" with a red 4, and a press opens Notifications
- [ ] Given 12 unread, then the number is "9+"; given none, a failed or a refused read, then there is no number
- [ ] Given 2 jobs under Needs you, then the Jobs tab has a red 2 on every tab and is read as "Jobs, 2 need you"
- [ ] Given none, a failed first read, or a refusal, then the Jobs tab has no number
- [ ] Given a tech who sees only their own jobs, then nothing is asked and there is no number
- [ ] Given the app in the background, then neither number is asked
