# Acceptance: the Servlex look

Each line becomes one test with the same words. Stage 1 is written out here. A row of stages 2 to 4 adds its own file before it is built.

## The switch (B893)

- [x] Given `EXPO_PUBLIC_NEW_LOOK` is not set or `off`, when either app opens, then every page looks as today and Appearance has no "New look"
- [x] Given `choice`, when a person turns "New look" on, then this device shows it at once and after a restart, and other devices don't change
- [ ] Given `choice` and "New look" on, when the person turns it off, then today's pages are back and nothing they typed is lost
- [x] Given `on`, then everyone sees the new look and Appearance has no "New look"
- [x] Given another value, when an app starts, then it stops and names the variable, never the value
- [x] Given a page that is not rebuilt, when the new look is on, then it works as before in the new colors

## Colors and parts (B894 to B896)

- [x] Given each step, then its color, its words and its icon come from one place for the phone and the web
- [x] Given every pair of text and background, in Light and Dark and over every picked background, then it passes AA
- [ ] Given any look (Light, Dark, Same as phone) and any background of Appearance, when a rebuilt page opens, then it shows in that look with that background behind its cards, and Appearance has them all (Edan, 2026-12-28)
- [ ] Given the day's jobs, when 0, some or all are done, then the logo line is empty, part drawn or whole, and a screen reader says "3 of 8 jobs done"
- [ ] Given reduced motion, then nothing glides, glows or draws itself
- [ ] Given the largest text size, then the blue card, the numbers and the tab bar stay readable and cut no button

## Today, the owner (B897, B899, B904)

- [x] Given a late job, a job with no tech and a normal day, when Today opens, then the blue card says the late job; without it the job with no tech; else the next job (phone B899, web B904)
- [x] Given it is before noon and no job has started, then the card says good morning with the person's name (phone B899, web B904)
- [x] Given each job of the day, then it shows once, under its step, done last (phone B899, web B904)
- [x] Given more than three jobs in a step, then three show with "Show N more" (phone B899, web B904)
- [x] Given done and open jobs, then Booked, Paid so far and Left for you are whole cents that match the split, and an owner's own job counts whole (phone B899; the web shows jobs done, Booked and Paid so far, as its picture)
- [x] Given a job with no price, a price of zero, a loss from parts, and an odd cent, then Left for you follows the same rounding as the close
- [x] Given no jobs ahead, when it is before 00:00 in the business's time zone, then Bax and the day's numbers show (phone B899, web B904)
- [x] Given no jobs ahead, when a job comes in for tonight, then Bax goes and the job shows (phone B899, web B904)
- [x] Given 00:00 passes while Today is open, then it shows the next day and its jobs (phone B899, web B904)
- [x] Given a job from yesterday is not closed, when the next day starts, then it still shows under Needs you (phone B899, web B904)
- [x] Given a phone and a business in two time zones, then the day is the business's (phone B899, web B904)
- [x] Given a job is swiped on the phone, then Call customer, Call tech and Change tech show, and a screen reader has the same three as actions
- [x] Given a job with no phone saved for its tech, then Call tech is not there
- [x] Given a business with no techs, then "Who goes" and "Needs a tech" are nowhere (phone B899, web B904)
- [x] Given Today on the web, when a job is dropped on a name or a name is picked in its row, then the tech is changed as by Change tech, with the same overlap question
- [x] Given a row of Today or Jobs that is a moment old, when a tech is changed there, then the job is read again first: it asks if the tech has left or is there, and says the job changed, sending nothing, if the tech lost the job or closed it
- [x] Given a row of Today or Jobs whose tech is already there, then the tech can be changed in the row too, and it asks first; given a closed job, then not
- [x] Given a drop fails, then the job goes back to its place and a sentence says why
- [x] Given loading, an error, no connection and two businesses, then each shows as today's page does (phone B899, web B904)
- [x] Given the owner has jobs of their own today, then "My jobs" is the first group, with how many are left and the next step as a button, and those jobs are in no other group (phone B924, web B904)
- [x] Given the owner has no jobs of their own today, or works alone, then there is no My jobs group (B924)
- [x] Given one of their own jobs in another list, then it has a You sign that a screen reader says too (B924)
- [x] Given a job is swiped to the right, then its next step shows, and all the way does it as its button does, with the same questions first (B925)
- [x] Given a job is swiped to the left all the way, then nothing happens by itself (B925)
- [x] Given the first job that can be swiped, when Today opens for the first time, then it opens and closes once with the line "Swipe a job to call or change it"; after Got it or a first swipe it never comes back (B925)
- [x] Given reduced motion or a screen reader, then nothing moves by itself and the line still shows, once (B925)

## Today, the tech (B898, B900)

- [x] Given three offers, then they are side by side, the soonest first, with "1 of 3"
- [x] Given an offer with a price, then it says what the tech keeps "of $150"; with no price their percent and "no price yet"
- [x] Given an offer before accept, then no answer of the API and no screen has the street, the notes or the customer
- [x] Given an offer at the time of a job the tech has, then it says "You have another job at 2:15 PM" and the button says "Take both"
- [x] Given someone else took it, when the tech presses Take it, then it says so, with OK
- [x] Given someone else took a job on the screen, then its card says "Taken" and leaves after 3 seconds, but not while a finger is on it
- [x] Given a job with no price yet, then the offer says the tech's percent and what this job type usually leaves, and no range without enough past jobs
- [x] Given Take it, when Undo is pressed within 5 seconds, then the offer is back for this tech and for the others who had it
- [x] Given the tech is already on the way, or 30 seconds passed, when undo is sent, then 409 `undo_too_late` and nothing changes
- [x] Given two techs, when one takes a job and undoes while the other accepts, then the other has it or it is open for both, never two techs and never none who can take it
- [x] Given I can't, when Undo is pressed within 5 seconds, then nothing was sent
- [x] Given I can't and the app closes before 5 seconds, then the no is sent the next time it opens
- [x] Given no connection, or not taking jobs, then no offers show and a sentence says why

## The job page (B901 to B903, B905)

- [x] Given each step, then the line's dot is the next step and passed steps have their time
- [x] Given the owner's page, then it has Job, Money, Parts and photos, and History, and opens on Job
- [x] Given a job with no tech, then who can take it comes first, the first free on top and "I'll take it" last
- [x] Given the owner's own job, then it has On my way, I'm here and Close the job, and Money shows no split
- [x] Given the tech's page, then the address is the title, "Before you go in" stands above the details, and one button is the next step
- [x] Given Close the job, then a sheet asks only how the customer paid, and "The amount was different" and Parts used open the rest
- [x] Given everything the close form of today can save, then the new close can save it too, also offline
- [x] Given a job is closed, then a full blue page says what is theirs, and a loss or zero is said plainly
- [x] Given History, then each step has who and when, and a person who left has no name
- [x] Given stock parts are not built, then no page names a van or stock

## Permissions

- [x] Given a tech, when they ask for `leftCents`, then the board is not theirs to read (403), and it is null for someone who sees every job but not the balances; when they ask for a job's history, then 403
- [x] Given a tech with no offer on a job, when they ask for the offer, its price or undo, then 404
- [x] Given a tech who had the offer but did not take the job, when they send undo, then 404 and nothing changes
- [x] Given an offer, then its price is only the price the customer was told, their own percent and what they keep, never another tech's percent
- [x] Given an owner of business A, when they ask for the history of a job of business B, then 404

## Out of scope

- Which new sections to build (Inventory, Invoices, Price list, Expenses): the product owner's own answer, stage 5
- Reviews from customers, live tracking, routes on a map
- New words for what the app already names, and any change to money rules

## Jobs on the web (B910)

- [x] Given Jobs opens, then the jobs stand by day: today, the days ahead, then the days before, each with how many; in today the open ones come first by time, then the done ones
- [x] Given a job of an earlier day that is late, has no tech, is not closed or not paid, then it stands first, under Needs you, with its date; one of today or later, and every one under Not paid, stands in its own day
- [x] Given only a part of a day is read, then its count is the whole day's or left out, never the part's
- [x] Given a job, then its line says the time, the customer, the work and the place, the tech, its step as a solid cell, the price and how it was paid; late says how late
- [x] Given All, To do, Done or Not paid is pressed, then the list is asked for that, and the dates, techs and payments picked in Filters stay
- [x] Given the person does jobs too and has techs, then there is a Mine pill, and their own jobs say "You"; a business of one has no techs in its lines
- [x] Given a link opened a view that no pill says (Needs you, In progress, Canceled), then a pill names it and any other leaves it
- [x] Given a tech is picked in a line, then the job is given or moved as on Today, with the same questions, and a failed one says why
- [x] Given Not paid, then each line has Mark paid; elsewhere it says Invoice sent
- [x] Given loading, an error, no connection, no match and no jobs at all, then each shows as today's page does
- [x] Given the new look is off, then Jobs is today's page

## Calendar on the web (B932)

- [x] Given Day opens, then seven days stand over it, today first, each with its date and "2 need a tech", "3 jobs" or "Free"; a day before today with no jobs says "No jobs"
- [x] Given a day of the seven is pressed, then it shows at once, with no new read, and the seven stay as they are
- [x] Given the arrows, then the seven days move by a week and the same weekday stays picked; Today goes back
- [x] Given a day, then the first column is "No tech" and the last is "You", when the person does jobs; one who works alone has "No tech" only when such a job is there
- [x] Given a job, then it is one solid block in its step's color with the customer, the time, the work and the place, and its step in words; late says how late, done and canceled are light
- [x] Given a job that waits for an answer, then it says Waiting and is not counted as one that needs a tech
- [x] Given a job is pressed, then its panel opens, where a tech is picked or changed; an empty half hour starts a new job then
- [x] Given Week, then each tech's jobs are solid cards that say their step, and a press on a day opens it
- [x] Given a phone's window, then the seven days are small with a dot for what the words say, over the list and the hours of the techs in the same colors
- [x] Given loading, an error, no connection and a refused read, then each shows as today's page does, and after a refusal no day says how full it is
- [x] Given the new look is off, then Calendar is today's page and asks for one day

## Colors of every other web page (B913, B915)

- [x] Given the new look with no background picked, then a card is a light gray group with no line around it, and a table's lines lie on the page, with no card
- [x] Given a drawing is picked as background, then cards and tables stay as today's, so every word can be read over it
- [x] Given the new look, then no column label is in capitals, on any background
- [x] Given Dark, then the groups, the charts and their words pass WCAG AA
- [x] Given a chart, then its quiet parts are cool gray, not beige
- [x] Given the new look is off, then every page looks as before

## Money and Insights on the web (B913)

- [x] Given Money opens, then Techs owe you and You owe stand side by side, each with its total and one line per tech: name, how many jobs, the amount and Settle
- [x] Given nobody is on one side, then that side says so in one line; given a tech with $0.00, then they are named under "All settled", and a press opens them
- [x] Given a tech with an open question, then their line says so, and the questions line stays over the page
- [x] Given a tech's line is pressed, then their panel opens as today; Settle opens the same step
- [x] Given no right to settle, then no line has Settle; given no connection or old numbers, then Settle does nothing
- [x] Given past settle-ups, then each says the day, who paid whom, how many lines, the amount and a green Settled; a press opens it
- [x] Given Look back is pressed, then This month and History stand there; who may not see Insights has no tabs
- [x] Given loading, an error, no connection, old numbers, no access, a settle-up that failed and no techs, then each shows as today's page does
- [x] Given Insights, then every card, number and link of today is there, in the new colors
- [x] Given the new look is off, then both are today's pages

## Customers and Team on the web (B915)

- [x] Given Customers opens, then its rows stand under a blue Latest; given a search, then there is no title over what was found
- [x] Given a customer is opened, then the numbers come first, then two tabs: Jobs with how many, and Good to know with the details, the properties and a card that couldn't load
- [x] Given their jobs, then the open ones stand under a blue Coming up, the soonest first, and the others under a green Before; a part with none is not shown
- [x] Given a job of theirs, then its step is in the step's color; a done one says its amount; a press opens it as today
- [x] Given another customer is opened, then their panel starts on Jobs
- [x] Given Team opens, then the techs stand under a green Right now, each with where they are now: at a customer, on the way, when the next job starts, free, or off
- [x] Given a tech is late, then their line says how late, in red; given a tech at work, then their step is in its color
- [x] Given the board can't be read or is not theirs to see, then a line keeps the phone, and nothing says it failed
- [x] Given invites wait, then they stand under the team as Waiting to join, with Send again for one that expired
- [x] Given a tech is opened, then tabs show Jobs, Money, Days off and More, only those the person may see; share, turn off, erase, notes and days off work as today
- [x] Given something typed and not saved, when another tab is opened and closed again, then it is still there
- [x] Given loading, an error, no connection, no access, no match and nobody yet, then each shows as today's page does
- [x] Given the new look is off, then both are today's pages

## New job on the web (B908)

- [x] Given New job opens on a wide window, then it is a wide sheet in the middle: the form on one side, the team's day on the other
- [x] Given "Who is it for?" is empty, then a press on it lists the latest customers; given a name, a number or a street is typed, then who fits it, with the typed part in blue, and Someone new last
- [x] Given a customer is picked, then a card says their name, number and address, each with Change, and what they had before; Change on the customer goes back to the search
- [x] Given Someone new is pressed, or a whole number that nobody has, then phone, name and address are fields, and what was typed is in the right one
- [x] Given a person who may not see customers, then the three fields show at once
- [x] Given When, then Now, today at 4:00 PM (while it is ahead), tomorrow at 8:00 AM and Other time are one press each; Other time asks a day and a time
- [x] Given a job type, then the sheet says how long it takes and what it usually costs
- [x] Given the day, then each tech has a column with their jobs in the step's color and "You" is last; each says the first time they are free for this job, from the time picked in When
- [x] Given a free spot is pressed, then that tech and that time are picked, a solid block shows the job there, and the main button names the tech; "Free now" keeps the job for now
- [x] Given a spot was pressed, then the free spots of the others stay where they were
- [x] Given names are pressed, then the job is offered to all of them; given nothing is pressed, then to everyone free, as today
- [x] Given a tech who takes no offers or is off, then their column says so and has no spot
- [x] Given Decide who later is pressed, then the job waits with no tech; a second press takes it back
- [x] Given tomorrow or another day is picked, then the day beside the form is that day
- [x] Given a business with no techs, then there is no day and no "Who goes": the job is the owner's
- [x] Given a narrow window or a day that can't be read, then who goes is picked from a list, as today
- [x] Given a draft, a refusal, a busy tech, no connection, a customer with an open job and a tax rate, then each works as in today's form
- [x] Given who works alone opens Today, then the day says "Free from 3:45 PM" or "Free all day", and a press on an hour still ahead starts a job at that time (its look: B953)
- [x] Given the new look is off, then New job is today's panel

## Find on the web (B911)

- [x] Given the sidebar, then Find is its first line with its keys (⌘K on a Mac, Ctrl K elsewhere); on a phone's window it is in the menu
- [x] Given a press on Find or its keys, then one field opens over the page with the focus in it; the keys again or Escape close it, and the focus goes back
- [x] Given another dialog is open, then the keys do nothing
- [x] Given nothing is typed, then New job and the pages the person may open show
- [x] Given two letters or more, then the jobs that fit show with their time and step, and the customers that fit with their number, street and last job; the typed part is blue
- [x] Given both open and closed jobs fit, then the open ones come first
- [x] Given a phone number typed in any way, then its digits are what is looked for
- [x] Given more fit than show, then it says how many and to keep typing
- [x] Given a customer fits, then "New job for" the first of them is there; it opens New job with them in it
- [x] Given a page's name is typed, then that page is there too, the pages of Settings as well
- [x] Given the arrow keys, then they move over every group; Enter opens what is marked, at first the first one; while it still looks, Enter waits
- [x] Given a job or a customer is picked, then its panel opens on its page
- [x] Given nothing fits, then it says so and what can be typed
- [x] Given one of the two reads fails, then the other shows, with a line and Try again
- [x] Given a person who may not see jobs or customers, then those are not asked for
- [x] Given the text typed, then it is never in the page's address, and is forgotten when Find closes
- [x] Given the new look is off, then there is no Find and the keys do nothing

## Settings and notifications on the web (B916)

- [x] Given Settings, then its tabs are one gray pill and the page that is open is a white pill in it
- [x] Given Business, then each row has its name over what is saved, with its Edit at the end; an open row's fields take the whole width
- [x] Given no drawing behind the page, then the titles of Business, Appearance and Help stand on it and only what is under them is in a gray group; job types lie on the page, as the table in Jobs
- [x] Given a drawing, then the cards stay on it, white in Light, as on every page
- [x] Given Appearance, then the small pages of Light, Dark, Same as device and Clean have the new look's colors, and no drawing shows through them
- [x] Given Help, then Contact us is a gray group as the others, and works as before
- [x] Given the bell is pressed, then the notices stand under Now (the last hour), Today, Yesterday and Earlier; a time with none is not there
- [x] Given a notice, then an icon in a step's color says what kind it is, and a blue dot at the end that it is new; a screen reader hears "Unread"
- [x] Given the new look is off, then Settings and the notices are today's

## Estimates and invoices on the web (B930)

- [x] Given a job's estimate or invoice with no drawing behind the page, then the titles beside it (Send to, Options, Payment, History) stand on the page and what is under them is a gray group
- [x] Given an invoice that was made or sent, then it is a white sheet on the page, as the receipt in Settings; in Dark it is a dark one
- [x] Given History, then each line has a dot in the color of what happened: sent blue, failed red, paid green, made or canceled gray
- [x] Given a drawing, then the cards stay on it
- [x] Given the new look is off, then both pages are today's

## Empty and error pages on the web (B919)

- [x] Given a business with no jobs, no customers, no techs or no balance yet, then the page says what comes there beside a 3D picture, with the one next step where there is one
- [x] Given a filter or a search nothing fits, then the picture is a torch, and what clears it is there as before
- [x] Given Not paid with nothing in it, then the picture is a cup of coffee: good news
- [x] Given a month with no closed job in Insights, then the picture is a measuring tape, with Change date range
- [x] Given a page that didn't load, then it has the barrier with Try again; a panel that didn't load has only words
- [x] Given an address with no page, then it says nobody lives there, with Bax before three doors and Go to Today
- [x] Given a narrow window, then the picture stands over the words
- [x] Given a screen reader, then no picture is read: the words say it all
- [x] Given the new look is off, then every one of them is today's and no picture is loaded

## Log in and the first day on the web (B917)

- [x] Given log in, create an account, the code or a new password, then the form stands beside a blue panel with the whole logo and "Your day, sorted"; in a narrow window the form is alone
- [x] Given the emailed code of a new account, when its last digit is typed or pasted, then it goes on by itself, once. A wrong code clears the boxes and the next one goes on the same way; after another problem (no connection, too many tries) the code stays and waits for the button
- [x] Given a code is being checked, then Edit waits too, so a late answer never lands on the form
- [x] Given a setup step, then its bars are blue and what it shows (the phone, the receipt) stands on the blue panel
- [x] Given the new look is off, then every one of them is today's

## Small questions, chips and gray buttons on the web (B928)

- [x] Given a small question (cancel a job, leave without saving, a settle-up, erase a tech), then it is a gray card with white groups in it, and its buttons share the row
- [x] Given a button that is not the next step, then it is gray with no line; in a question it is white
- [x] Given the filters of Jobs or the length of a job, then the chips have no line and a picked one is solid blue
- [x] Given the new look is off, then all of them are today's

## Import and Compare months on the web (B921)

- [x] Given an import, then its steps are a thick blue line whose dot is this step, as a job's
- [x] Given an import that is done, then a cup of coffee stands beside the words and the two buttons, and a screen reader hears that it is done
- [x] Given the columns with no drawing behind the page, then they are a table on the page; a wrong one stays red
- [x] Given Compare months, then Same month last year is solid blue while it is on
- [x] Given the new look is off, then both pages are today's

## Loading, no connection and messages on the web (B931)

- [x] Given a page that loads, then it shows a list's shape, and what loads is only heard; Today shows its blue card first
- [x] Given a person who asked for less motion, then the shapes stand still
- [x] Given no connection, then the gray line says it as before, and its button is white
- [x] Given a job was given, then the message is dark in Light and light in Dark, with Change and a close on it
- [x] Given the new look is off, then all of them are today's

## Choose several jobs on the web (B927)

- [x] Given open and closed jobs, then only an open one can be chosen, and the box over the list chooses them all; Clear lets go of them and the keyboard goes on from the list
- [x] Given two jobs are chosen, when a name is picked under Give to, then each is sent on its own and one message counts them
- [x] Given one of the chosen has a tech on the way or there already, then the others go and it asks about that one by name
- [x] Given two jobs are chosen, when they are canceled, then it asks once and each is canceled with the reason
- [x] Given one of them is refused, then only that one stays chosen, and the question says so
- [x] Given a refused one leaves the list, as it was closed meanwhile, then the question still says so
- [x] Given the canceled ones leave the list, then the keyboard goes on from the list
- [x] Given every job of the list was canceled, then the keyboard still goes on from the list
- [x] Given the list has not read again yet, then the canceled ones are not chosen any more
- [x] Given a chosen job is not in the next list, when the first list is back, then it is not chosen
- [x] Given jobs were given together, when one of them is given again on its own, then the message is about that one
- [x] Given someone who may neither assign nor cancel, then no line has a box

## The menu of the right mouse button on Jobs (B942)

- [x] Given an open job, then its menu holds what its line can do, and Cancel stands last
- [x] Given a done job, then nothing in its menu changes it
- [x] Given a press beside the jobs, then the browser's own menu opens
- [x] Given a long press of a finger, then the browser's own menu opens
- [x] Given a list too narrow for boxes, then its menu has no Choose
- [x] Given a job with a tech, then Change tech opens the list of who else can go
- [x] Given an invoice nobody paid, then Mark paid asks how it was paid
- [x] Given Cancel this job, then it asks about that one and cancels it
- [x] Given the question is closed with Keep it, then the keyboard goes on from that job
- [x] Given Copy the address, then it is copied and said; when the browser refuses, it says so
- [x] Given Assign, then the list of techs of that job opens
- [x] Given a name that is cut, when the mouse stays on it, then all of it shows

## Ask several techs from a line (B944)

- [x] Given two names are picked, then both are asked at once and one message says how many
- [x] Given someone took the job meanwhile, then it says that nobody was asked and why
- [x] Given no answer, another job asked, then the first again, then the first has the same key
- [x] Given the API asked none of them, then it doesn't say that it worked
- [x] Given the business is changed before the answer, then the other business hears nothing of it
- [x] Given a job that has its tech, then its list has no Ask several
- [x] Given two are asked from the row of Today, then both get the offer and nobody is given the job

## What a customer opens (B918)

- [x] Given a receipt, then who it is for, the total and how and when it was paid come first, then the job, the tax, who did it and where
- [x] Given a business with a phone, then a receipt says whom to call when something is not right; with no phone it does not
- [x] Given an open estimate, then its buttons are "Yes, do it" and "No, thank you", and it says what yes means
- [x] Given an approved estimate, then it thanks the customer by first name and says the answer with its day
- [x] Given any of these pages, then it has no blue

## Emails (B940)

- [x] Given an estimate, a receipt or an invoice, then its amount stands large, with one quiet line under it
- [x] Given a business a customer can answer, then every customer email says "Reply to this email"; an estimate and an invoice also give the phone; with neither, nothing
- [x] Given a customer email, then its address, why it came and Unsubscribe are in the same card, Unsubscribe last
- [x] Given an invite, then it greets by first name, has no picture, and says neither who invited nor the percent

## Jobs on the phone, and money on a job (B948)

Edan, 2026-12-29, of the Not paid screens: "the design looked like the old design that we had, not the new design".

- [x] Given Jobs, then each group's title has the color of what it holds, a row has its customer alone in the title, and at its end the time or the money over the step's word
- [x] Given a job that needs something, then its line says why (red: late or not paid, quiet: no tech, orange: the rest) with the one button it had
- [x] Given a pressed filter, then its pill is full of its color; Not paid is red, as its title
- [x] Given Close the job with another amount, then the price is big, every way to pay and Not paid yet are pills in one row, and it sends what it sent
- [x] Given Mark paid, then it is a bottom sheet with an X, as the other questions of the new look; so are all small sheets
- [x] Given Jobs to settle, then its groups and rows are those of Jobs, and a saved list has its buttons off

### As drawn (Edan, 2026-12-29 16:58: "Make sure to follow the standards of ui ... and the designs that i approved")

- [x] Given Jobs, then its pills are All, To do, Done, Not paid, then Filters; what needs you is the first group
- [x] Given Not paid, then one red group has the sum, and each line the money and its day (none on a job of today)
- [x] Given Mark paid on a job with a price, then it asks "How did Grace pay $216.50?" with big answers, and a press is the answer
- [x] Given an answer the tech may have the money of, then it asks who has it first, and nothing is sent before
- [x] Given another amount or no price, then the page with the big price opens
- [x] Given another price at closing, then "The price told was $160." stands under it

## Calendar on the phone (B909)

Picture `6-jobs.webp`, "Calendar". Edan, 2026-12-29: "After you finish continue". A tech's own days are My schedule, a page of its own.

- [x] Given Calendar opens, then its title is "Today" with "8 jobs, 2 need a tech" under it; another day has its weekday and its date
- [x] Given the seven days, then the shown one is a white card, today is blue, and a dot says jobs (blue) or a job that needs a tech (orange); the words are read aloud
- [x] Given a day, then "No tech" is the first column, then the techs, and "You" is the last, when the person does jobs; one who works alone has "No tech" only when such a job is there
- [x] Given a job, then it is one solid block in its step's color with the customer's first name and the work; late is red, done is light green, canceled is gray and is not counted
- [x] Given a job is pressed, then it opens as from Jobs; a screen reader hears its time, customer, work, step and tech
- [x] Given today, then a line shows the time now over the hours, and the page opens near it
- [x] Given an empty place ahead is pressed, then New job opens then, with the column's tech; Add a job is under the hours for who can't press a place
- [x] Given many techs or large text, then the columns move to the side with their names, and the hours stay
- [x] Given a tech who is off that day, then "Off" stands under the name
- [x] Given loading, an error, no connection and a refused read, then each shows as today's page does
- [x] Given the new look is off, then Calendar is today's page

## Money and Insights on the phone (B912)

Pictures `21-today-colors-phone.webp` ("Money", "Tech, money", "Tech, my month") and `7-money.webp` ("Settle up", "Insights"), `31-finding-and-settling.webp` ("Settle-ups", "One settle-up"). Expenses is not approved, so there are two tabs.

- [x] Given an owner's Money, then two tabs stand under the title: Settle up and Look back
- [x] Given Settle up, then "Techs owe you" (green) and "You owe" (orange) each have their sum and one line per tech: picture, first name, how many jobs, the amount and Settle
- [x] Given nobody is on one side, then that side says so in one line; given techs with $0.00, then they stand under "All settled", and a press opens them
- [x] Given a tech's line is pressed, then their page opens as today; given no right to settle, then no line has Settle; given old numbers, then Settle does nothing
- [x] Given the settle-up day is known, then one line under the groups says it
- [x] Given customers who didn't pay, then a red group says how many jobs, their sum and how long the longest waits, and opens Jobs to settle; with none, Jobs to settle is a plain line
- [x] Given Settle is pressed, then the sheet is titled "Mike owes you $834.75", shows why line by line ("Mike took $150, keeps $52.50"), and has one button, "Mike paid me"; what it sends is as today
- [x] Given a tech's Money, then the tabs are Settle up and My month; the first says who owes whom by the business's name, why, and each job behind it, which they can ask about
- [x] Given My month, then the month with its arrows, this week, the charts, and the ways to past settle-ups
- [x] Given one tech's page, Insights, its parts and My week, then every card of today is there as a plain white card
- [x] Given loading, an error, no connection, old numbers and a refused read, then each shows as today's page does
- [x] Given Settle-ups (`31-finding-and-settling.webp`), then the buttons are Everyone and first names, each month is a group, and a line says "Mike paid you" with its days and how many jobs; what came to the owner is green
- [x] Given one settle-up, then the title says who paid whom, under it the days and who closed it, then the amount, how it adds up, and the jobs with their total; the lines have a minus only when they add up to the amount
- [x] Given the new look is off, then all of it is today's pages

## Customers and Team on the phone (B914)

Picture `8-the-business.webp` ("Customers", "One customer", "Team"). One tech is not drawn: it has the parts of the web's (B915).

- [x] Given Customers, then how many stand under the title, the rows under a blue Latest, and each says the last job with its day in words and what they paid so far; given a search, then there is no title over what was found
- [x] Given a person who may create jobs, then a round "+" beside the title starts one: a customer is saved with their job
- [x] Given one customer, then the address and since when stand under the name, then Directions, Call and Message, three numbers, and two tabs: Jobs with how many, and Good to know
- [x] Given their jobs, then the open ones stand under a blue Coming up, the soonest first, the others under a green Before; not paid is red, a note is under its job, and a press opens the job as on Jobs
- [x] Given Good to know, then phone and address are copied by a press, then the company, the email and the properties
- [x] Given Team, then the techs stand under Right now, each with where they are and their step in its color; late is red, and a tech at a customer with other jobs today says how many
- [x] Given the board can't be read, then a tech's line keeps the phone or the days off, and nothing says it failed
- [x] Given invites wait, then each says how long its link works, with Send again; an expired one says so in orange
- [x] Given one tech, then Call and Message, and tabs: Jobs (of today), Money (who owes whom and how much, and the share), Days off and More (phone and notes), only those the person may see
- [x] Given a share or notes typed and another tab opened, then they are still there, and Save is there on every tab
- [x] Given loading, an error, no connection, no access, no match and nobody yet, then each shows as today's page does
- [x] Given Edit customer and Invite a tech, then they are today's sheets on the new ground
- [x] Given the new look is off, then all of it is today's pages, and Team doesn't read the board

## Me and settings on the phone (B935)

Pictures `21-today-colors-phone.webp` ("Me", "Notifications", "Tech, me"), `8-the-business.webp` ("Your business", "What we tell you about", "Light and dark", "Help") and `33-account.webp` ("Your account"). Only what the app has: no Inventory, Price list or Van.

- [x] Given Me, then the business stands first, then My schedule, Customers, and Team with how many techs, then under the person's name Your account, Notifications, Look, Join a team and Help, each with a white icon in a color; Log out is a link
- [x] Given a person who may not see customers or manage a team, or who manages several, then that row is not there
- [x] Given the business page, then phone and street stand under their names, and the time zone is with techs and money
- [x] Given the bell, then the notices stand under Now, Today, Yesterday and Earlier with their kind's icon, a blue dot on a new one, and Mark all read when there is one; when some did not go through, the page says so
- [x] Given Notifications in Me, then it is what we tell them about, with today's switches
- [x] Given Your account, then the saved email and username stand under their names, Download my data is a row, and Delete my account is a red link
- [x] Given Look, then the choice of New look, Light, Dark, Same as phone and every background is there
- [x] Given Help, then the questions come first, then Write to us, which opens the form, and the email
- [x] Given a page to edit one thing (name, address, tech share, password), the first notifications ask or Delete my account, then it is on the gray page with white fields and cards, and works as before
- [x] Given the new look is off, then all of it is today's pages

## Getting around the web, and pages that fit (B950)

Edan, 2026-12-29: "the button of new job there is gray not like on Today", "make sure we have good navigation in the app", "fit good in the screen without scrolling if not needed". Pictures `14-web.webp`, `22-today-colors-web.webp` (the menu) and `19-compare-phone-and-browser.webp` (a phone's browser).

- [x] Given any page of the owner's web, then New job is blue; on Team, Invite a tech stands beside it in gray
- [x] Given the menu, then its pages stand in three groups (Today, Calendar, Jobs, Customers; Money, Insights; Team), and the open page is blue
- [x] Given a phone's window, then Today, Jobs, Money and More stand in a bar at the foot of the page, with a round New job beside it when the person may add one; More opens the whole menu and is blue on the pages that are only there
- [x] Given a phone's window, then there is no menu button and no New job at the top, only the bell beside the title; the end of the page is never under the bar
- [x] Given Get started on a business that has a job, then it is one line: how many are done, the next step with Start, and Hide; before the first job it is today's card
- [x] Given a window of 720 px and more, then Calendar's hours scroll in their own box and the page does not
- [x] Given the new look is off, then all of it is as before

## Web on a phone, as the phone app (B951)

Edan, 2026-12-29, of a picture of the web on a phone: "On the phone screen follow the design we closed in Today". Pictures `19-compare-phone-and-browser.webp` ("Browser, Today"), `4-day-that-feels-alive.webp` and `23-my-jobs.webp`. Only in a window under 600 px, in the new look.

- [x] Given any page, then the page is gray, its cards are white, its title is 34 px and bold, and a button on the page is a white pill (gray in a card)
- [x] Given Today, then it stands in this order: the date over the title, the blue card with no numbers, four counts, the day's money, Get started as one line, what needs you, My jobs, and the jobs by step
- [x] Given a count is pressed, then only its jobs show, or "No jobs here now."; pressed again, all
- [x] Given a job on Today or in Jobs, then it says the same words as in the phone app: who, what and where, and at the end the time or the money over the tech or the step; a job with no tech has Assign
- [x] Given Today, then the team's hours and the bar of steps are not there: Calendar and Team have them
- [x] Given another background, then it stays behind the cards
- [x] Given the new look is off, or a wider window, then nothing changes

## The whole window on the web (B952)

Edan, 2026-12-29, of Calendar in a wide window: "use the full size of the screen", "make the top of the page smaller that more data will fit, and sticky, in the web only", "break pages into components", "scrolling inside components and expanding". The web in the new look, from 600 px.

- [x] Given any page and any width, then the page uses all of the window beside the menu; a form keeps a width that is easy to read
- [x] Given any page, then its top is low and stays while the page scrolls: the title with its line under it, the page's own tools, New job and the bell. With room they are one row, else the tools take a second one
- [x] Given the keys move to something, then it is never under the top
- [x] Given Calendar, then the arrows, Today and Day / Week are in the top, and the hours fill the rest of the window in one box that scrolls; the page does not. A short day has taller hours, so no room stays empty
- [x] Given Jobs, then the views, the search and Filters are in the top, and the names of the columns stay under it
- [x] Given a day in Jobs or a step on Today, then a press on its title closes it and opens it again; the count stays, and a screen reader hears which it is
- [x] Given Today, then a step shows all its jobs when the page still fits the window, else its first three and "Show more"; the team stays beside the jobs and scrolls by itself when it is long
- [x] Given a job in Jobs, or a past settle-up, then only its step is a solid cell. How it was paid is only text beside the price: "Paid, cash", "Not paid" in red, "Invoice sent" in blue (Edan, 2026-12-29: "find different UI for the money status that won't be confusing with the step", then "do only text")
- [x] Given Customers or Team, then the search is in the top, and from 1200 px the names of the columns stay under it
- [x] Given Money in a wide window, then who owes whom stands beside the past settle-ups
- [x] Given a phone's window, then its layout stays; how a job was paid is only text there too
- [x] Given the new look is off, then nothing changes

## New job on the phone (B907)

Picture `1-smart-fields.webp`. With the new look on; the rules, the draft and what is sent are today's.

- [x] Given New job opens, then there is one field, "Phone, name or address", and under it the latest customers with their addresses; nothing else is asked yet
- [x] Given a number, a name or a street is typed, then who fits it shows with the typed part in blue, and Someone new last; with too little typed, the latest ones that fit
- [x] Given a customer is pressed, then a card says their name, number and address, each with Change, and under it what they had before; then What is it, When, Price to say, Who goes and Before you go in
- [x] Given Change on the customer, then the search is back, empty; given Change on the address, a customer with several, or a problem with it, then it is a field
- [x] Given Someone new is pressed, or a whole number that nobody has, then phone, name and address are fields, what was typed is in the right one, and the first empty one has the keyboard; Search again goes back
- [x] Given an address is typed for someone new, then the ones that fit show in a card under the fields with "Use it as I wrote it" last, and nothing else until one is picked
- [x] Given a person who may not see customers, or a tech's Add a job, then the three fields show at once
- [x] Given When, then Now, today at 4:00 PM (while it is ahead), tomorrow at 8:00 AM and Other time are one press each; Other time opens the phone's picker
- [x] Given a job type, then the page says how long it takes; given a price, then it is big, with Change
- [x] Given a part is missing, then the one button at the end says which, and a press goes to it; Finish later is in the question after Cancel
- [x] Given the new look is off, then New job and Add a job are today's; only a job type with one price says "Usually $150", not "$150 to $150", in both looks

## Find on the phone (B934)

Picture `1-smart-fields.webp` ("Finding anything"). The same rules as on the web (B911), over every business of the person.

- [x] Given Today in the new look, then a round search stands beside the bell for who sees jobs or customers, and opens Find
- [x] Given nothing is typed, then the latest customers and New job are there, and no job is asked for
- [x] Given two letters or more, then the jobs that fit show, the open ones first, with their time and step, then the customers with where they live, and New job for the first of them; the typed part is blue
- [x] Given a phone number typed in any way, then its digits are looked for; given a job's number, then its row says it
- [x] Given more fit than show, then it says how many and to keep typing; given nothing fits, then it says what can be typed
- [x] Given a row is pressed, then its job, its customer or New job with them in it opens
- [x] Given one of the two reads fails, then the other shows, with a line and Try again
- [x] Given a person who may not see customers or add a job, then those are not asked for or shown
- [x] Given the new look is off, then nothing leads to Find

## Estimates and invoices on the phone (B936)

Picture `32-estimates-invoices-team.webp`. With the new look on; what may be done, the checks and what is sent are today's (specs phone-estimates, phone-invoices). Not in the app, so not drawn: a search of parts, "See what Holly sees", days late (a bill is due when it comes) and another day of paying.

- [x] Given a draft, then the page says who it is for, with Save draft at the top, the items, Before tax, Tax and Total, what goes with it, and one blue button that sends it to them
- [x] Given Add an item or an item is pressed, then a sheet asks what it is, how many and the price for one, and its button says what the line comes to; closed with nothing typed, no item is left
- [x] Given a new estimate opens, then no sheet covers it
- [x] Given a sent estimate, then their name is the title, with the big amount, how far it is (Sent, then their answer), the items with the tax, what can be done as rows, and Call as the blue button
- [x] Given "Sarah said yes" or "said no" is pressed, then a sheet with the amount asks how they told you, and a press is the answer; a failed try stays open and says why
- [x] Given an invoice, then their name is the title, under it its number and "not paid yet" in red or the day it was paid, the big amount, the lines with To pay, and Send it again, Call, Save as a PDF and Make a new version as rows
- [x] Given They paid me, here or on a list, then a sheet asks how they paid with one press a way, and says that it charges nobody
- [x] Given an estimate or invoice was sent, answered or paid, then What happened says each with its day, the newest first
- [x] Given the new look is off, then both pages are today's

## Empty, first day and error pages on the phone (B937)

Picture `11-empty-and-error.webp`; the 3D pictures and the words are the web's (B919). With the new look on.

- [x] Given a business with no jobs, customers, techs or balances yet, then a card has a 3D picture over what comes there, with the one next step where there is one
- [x] Given a filter or a search nothing fits, on Jobs, Customers or Find, then the picture is a torch, and what clears a filter is there as before
- [x] Given nothing needs the owner, or everyone has paid, then the picture is a cup of coffee: good news
- [x] Given a day without jobs in Calendar, then the picture is a van, and New job opens with that day while it is ahead
- [x] Given Today with no job at all, then it says "Nothing today", when tomorrow starts, and a gray button adds a job; with jobs that are all done, it is the mascot as before
- [x] Given a page that didn't load, then a barrier says "This one is on us", with Tell us (Help) and Try again; Money and Jobs also lead to the tabs that still work
- [x] Given a part that didn't load, or no connection, then a white card says it, with Try again beside it, and no picture
- [x] Given an address with no page, then it says nobody lives there, with the mascot before three doors, a way to Find and Go to Today
- [x] Given a new owner's Today, then the blue card says how many small things are left, the mascot welcomes them by name, and each first step has its own button; a done one has a green check
- [x] Given a screen reader, then no picture is read: the words say it all
- [x] Given the new look is off, then every one of them is today's

## Welcome, log in, join and setup on the phone (B938)

Picture `10-log-in-and-customer-pages.webp`. With the new look on; what is asked, checked and sent is today's.

- [x] Given the app opens signed out, then the page is blue with the logo and "Your day, sorted", Create account in white, Log in under it, and the terms; the clock of the phone is white on it
- [x] Given log in, create an account, a code or a new password, then the way back stands over a big title on the gray page, with white fields and one blue button, and no logo
- [x] Given log in, then no line repeats the title; where a line says what happens next (a code, an email), it stays
- [x] Given an invite, signed in or not, then the business's letters stand over "Join" and its name, then what the tech gets, and one blue button; the business they are in already is named
- [x] Given setup, then its two steps are gray pages with white groups
- [x] Given large text or a small phone, then every one of them scrolls to its last button
- [x] Given the new look is off, then every one of them is today's

## Small questions on the phone (B939)

Pictures `29-small-questions.webp`, `30-on-one-job.webp`, `35-questions-dark.webp`. What is asked, checked and sent is today's.

- [x] Given a question anywhere in the app, then it comes up from the bottom over the page: what happens, the main way in color, the safe one in gray, words in red for what is lost, and an X that changes nothing
- [x] Given a question that takes something away and has a safe way (stop offering a job, remove a note), then its main button is red
- [x] Given something is on its way, then neither the X nor the page behind closes it
- [x] Given cancel a job or give a job back, then the reasons have a round dot, the note is a white card, and the page stays in sight behind; giving back is blue, as nothing is lost
- [x] Given a list to pick one from, then every row has a round dot; several: a square with a check; something found while typing has neither
- [x] Given fix the amount, then the new price and why are in one card and the old split is struck through beside the new one, read aloud as before and after
- [x] Given edit a job, then where it is comes first, then what it is, then When? with the day, the start and the length as rows
- [x] Given a tech questions a line, then a sheet asks what is wrong here with the job in one sentence, a round dot per reason and what it should be
- [x] Given the owner writes to the tech of a done job, then a sheet has quick words that fill the field, and sends what the field says
- [x] Given a photo opens big, then the page is black with the X at the start, what it is in the middle and who took it under it
- [x] Given the new look is off, then every one of them is today's

Not here: the name of a free tech and the two jobs inside a question (Change a tech who drives, The tech is busy). The question says it in words.

## The iPhone version for the test (B906)

- [x] Given a `testflight` build, then each person picks the new look on their own phone, and a store build stays on today's

## Today with no jobs, and rows to press (B953)

Edan, 2026-12-30, of the web Today with no jobs: "where are all the bars (the blue bar, and the small bars of the statuses)", "better empty state", "I don't like that we have 2 New job buttons in one screen", "design the side calendar nicer", "make also all the row of the job clickable". This wins over pictures 2, 12 and 15.

- [x] Given a day with no jobs, then the blue card says so with "0 jobs today", "$0 booked today" and what is paid so far, and every step stands under it, light, with 0 and no press; also when a job from before is still open. In a phone's window the money shows in its own card, with no steps
- [x] Given a business of one, then the bar of steps shows on every day, as with techs
- [x] Given a day with no jobs, then one card with a picture says what to do next, with Open calendar and Find a customer. New job is only at the top of the page
- [x] Given who can't add a job, then no words ask for one; who can't see customers has no Find a customer
- [x] Given the day by the hour, then it is one quiet block: from when the day is free, a line for each hour, the time now with a dot. A free hour says "Add a job at 2:00 PM" when it is pointed at or has the focus; a touch screen shows its plus
- [x] Given a window of 1280x720 or more, then the page of an empty day doesn't scroll; a long day scrolls inside its block
- [x] Given a job's row on Today or in Jobs, then a press anywhere on it opens the job; its own buttons keep doing their own thing

## A day is 24 hours, and the steps always show (B954)

Edan, 2026-12-30: "Make the calendar scrollable until midnight, a day is 24 hours, take reference from Google Calendar", "Also in today calendar", "in the web, with tech and without", "show always all of the status bars but only when the number inside them is above 0 they are on bold". Pictures 52 to 55.

- [x] Given Day in the calendar (web, phone), the day beside New job or the day on web Today, then it goes from 12 AM to 12 AM and scrolls inside its own block, names and hours in place
- [x] Given it opens, then today starts two hours before now, another day at its first job, a day with none at 8 AM; a new read of the same day leaves it where the person put it
- [x] Given the team's day on web Today, then ten hours show, two arrows and the trackpad move all the lines together, and a bar says where in the day it is
- [x] Given a tech alone, then the same for their own day
- [x] Given web Today, then the five steps always show; one with 0 jobs is light and can't be pressed, one above 0 is solid and bold

## The whole team fits the calendar (B955)

Pictures 15, 38 and 43, approved 2026-12-30.

- [x] Given Day on a window from 600 px, then five columns fit next to each other, all as wide; more people scroll sideways
- [x] Given two or more done jobs at the same time, then they are one light "3 done"; a press shows their names, and a name opens its job
- [x] Given open jobs at the same time with no room side by side, then one "2 jobs" with the time; a press shows both
- [x] Given a block, then it says the name, the time and the work; in a narrow column the name and the time. The step is its color, the tooltip and what a screen reader says
- [x] Given today, then over each tech "Free now" or "Free from 11:15 AM", in a narrow column "Free 11:15"; another day says how many jobs
- [x] Given Week, then a job is one line, a day shows four and "3 more" (five when it is only one more), and the done ones are one line

## New job on the web: empty each time, and one card (B956)

Pictures 20, 29 and 34, approved 2026-12-30. Edan, 2027-01-01: closing New job resets the customer, and New customer comes first.

- [x] Given something is typed, when New job closes (Cancel, the cross, Esc, outside), then "New job closed" shows with Undo, and the next one opens empty; Undo brings everything back
- [x] Given nothing was typed, then it closes and says nothing
- [x] Given a name or a part of a number, then New customer is the first line with what was typed, and Enter takes it; a whole number of someone saved puts them first
- [x] Given a customer, then one row with name, number and address and one Change, which opens the fields
- [x] Given they have a job that is not over, then it says when right away, with Open it in a new tab
- [x] Given a picked free spot, then over the hours "Dana, free from 11:15 AM", and the button says "Send to Dana"; a busy one is said in orange
- [x] Given the last questions, then price, the job's own questions and Before you go in are rows of one white card

On the phone (pictures 20 and 29):

- [x] Given New job opens, then it is empty; a job left half typed waits in Not finished
- [x] Given something is typed in the search, then New customer is the first line
- [x] Given a customer, then one card with name, number and address and one Change: first the address, then Search again
- [x] Given they have a job that is not over, then it says when before a second one is made
- [x] Given the rest, then the times slide in one row, and one card says who goes and the price, each with Change
- [x] Given Change on who goes, then one list has everyone free, the person, nobody yet, and each tech with "Free now" or what they are on
- [x] Given the only other tech is busy, or the techs can't be read, then the row still says so, with Change or Try again
- [x] Given the words "Send to Mike" and "Free now", then both looks say them (the same words as the web)
- [x] Given More, then Urgent is first and a switch, and apartment, email and tax are rows of one card

## More on a laptop's screen (B961)

Edan, 2027-01-01: "now i just opened my laptop and the screen look like it is in closeup, can you fix this that a user will be able to see more in the screen?"

- [x] Given a computer in the new look, then words, rows, buttons and gaps are smaller on every page: at 1280 x 620 Jobs shows 15 jobs (it was 9) and Customers 11 (it was 7). Edan, the same day, of 13 jobs: "Do it a little smaller"
- [x] Given small words, then none is under 11 px
- [x] Given the Calendar, then an hour is 50 px high (it was 64)
- [x] Given a tablet, a phone, or the look of today, then the sizes stay

## Giving, doing and closing a job (B957)

Approved pictures 17, 24 to 26, 30 to 32, 35 and 36. The phone first, the web after it.

- [x] Given a job on the way, then the step it is at is bold on its line, the next one is a gray dot (web and phone)
- [x] Given a tech who is late, when the owner opens the job, then one card says who, how late, when it was due and when they left, with "Tell Grace" (a written message in the phone's own app, which the owner sends) and "Change the tech"; the job and the street stay under the name, and nothing is said twice
- [x] Given a closed job that is not paid, then the first card says "Grace owes you" with the amount and when it closed, with Send invoice beside it
- [x] Given How did they pay, then Cash, Card, Zelle, Venmo, Check and Not paid yet are six buttons in that order, everywhere the phone asks, and there is no Other
- [x] Given a tech who was paid in cash, when the job is closed, then the blue page says how much cash is with them and how much of it is for the business
- [x] Given an offer, then it says "fits your day" in green where nothing is in the way, no miles, and Take it is the wider button. A day that could not be read says nothing
- [x] Given a list of who can take a job (web and phone), then who can go first is on top with "Free first", and each one says "Free now", "Free at 2:15 PM" or "Free from 11:15 AM"; the person's own row comes after whoever is free as soon
- [x] Given the web asks how they paid (closing, Mark paid, an invoice), then it is the phone's buttons in the phone's order. Mark paid has the amount in its question; its field opens with "The amount was different", and the gray button says "Pick how they paid"
- [x] Given Assign on Today or in the Calendar of the web, then the job's panel opens with who can take it, the same as from Jobs
- [x] Given the owner sends a new job, when Today shows, then "Waiting for an answer" is the first group with that job on top, lit for two seconds, with who was asked; the message says "Sent to Mike" with Undo
- [x] Given Starts is pressed on the phone's Edit job, when the sheet opens, then the day's 24 hours show in Morning, Afternoon and Evening (today: from the next hour) with who is free for the job's length, without who is off; an hour with nobody says so in red and can still be picked; Another time takes any minute
- [ ] "You keep" on the tech's page before they arrive: needs the database (B962)

## Money, Customers, Team, Find, invite and notifications (B958)

Money on the web (pictures 12 and 37):

- [x] Given Money opens, then the blue bar says what the techs owe (else what you owe, else what customers owe, else "All settled"), from how many jobs and the settle-up day; beside it what you owe, what customers didn't pay and the jobs to settle. What is not read or not theirs to see is not there
- [x] Given the techs, then there is one list, the largest amount first: each row says the jobs and who owes, its amount and Settle on one line; a settled tech stays as a row with no amount
- [x] Given customers who didn't pay, then they are on the page, the longest wait first, with Mark paid; more than five open with one press
- [x] Given a tech or Settle is pressed, then the panel's title says who owes how much once, the jobs come first with the tech's name in them and add up, and the button is at the bottom with one line on what it does. The words are "owes you" and "You owe", never "gives"

Customers, Team and Find on the web, and the phone's Today:

- [x] Given Team on the web, then each row says where the tech is now in the color of the step, their day on one line of 24 hours, and what they owe; in a phone's window the place stands under the name
- [x] Given Find or the bell, then what needs the owner is first, with Assign on it; a notice never has the customer's name
- [x] Given Invite a tech, then the real share of the business is the first choice and it says what the tech gets
- [x] Given the phone's Today with no jobs, loading or offline, then the blue card, the steps and the money stay where they are. Offline is one line on every tab, and what waits for a connection is a list

## Swiping and My schedule on the phone (B929, B949)

- [x] Given a job in a list, when it is swiped, then at most two buttons show, with words; no money moves by a swipe alone, and each button is also on the job's page
- [x] Given the first days, then one line says that a job can be swiped, until "Got it"
- [x] Given My schedule, then seven days start today, a job still open from before is on top, the free time between two jobs is a line, and it never says that the day is over

## Account, set-up, estimate, invoice, Insights (B959)

- [x] Given Edit job, Look back, the first Insights, New estimate, an invoice or set-up on the web, then they match pictures 40, 42, 49 and 50
- [x] Given the phone's log in, create account, business and account forms, then the fields are rows of white cards, and the main button is at the foot

## Choosing several jobs on the phone (B943)

- [x] Given Jobs, when Choose is pressed, then only open jobs show, each with a square; the button says how many: "Give 2 jobs"
- [x] Given jobs were chosen, then Give lists who can take all of them, Time moves them, and Cancel jobs asks for one reason first. A job that could not be changed is named, the others are done

## Filters on the web (B945)

- [x] Given Filters, then When, Where it stands, Who did it and How they paid are side by side, and the button says how many jobs will show
- [x] Given Pick days, then two months show, a first and a last day are picked with the mouse or the keys, and the list shows the jobs of those days

## The review of the built look (B960)

- [x] Given any page of the web at 1280 and 390 and any of the phone's 77 screens, in Light and Dark, then titles, cards and words start on the same lines, and one thing has one name on web and phone
- [x] Given words in one line, then commas are between them, not dots; a job is "Rekey #1042" everywhere; the phone says "press"
- [x] Given a page of the phone still reads, then it shows the shape of its rows; a screen reader hears what loads
- [x] Given a button in a row of a table or a list, then it is light blue: Assign, Settle up, Mark paid

## An owner's own job (B992)

- [x] Given a job the signed-in owner does, when a list, a job's page, Calendar, a customer, Money or Insights names who has it, then it says "Owned by you", and the fact is called "Who", not "Tech"
- [x] Given such a job, then no share, no "You keep" and no "owes" line shows: all of it goes to the business, also in the questions and words of closing it
- [x] Given Insights, then the owner's own jobs are a row with no split, and no title calls the owner a tech

## Customer emails say more (B946)

- [x] Given the on the way, receipt and review request emails, then each starts "Hi Grace," with the first name only, or "Hi," with no name
- [x] Given a tech on the way, then the email says "Dani is on the way to you.", the work, the street and the planned time, as far as each is known, and a phone gets a "Call" button
- [x] Given a receipt, then it says how it was paid and the day ("Paid by card, Dec 17, 2026"), and lists the job, the tax when there is one, and the total
- [x] Given a review request, then its subject is "How did it go with Dani?" and it asks "Are you happy with the work?"; "Something not right? Reply to this email" shows only when someone reads the answer
- [x] Given an invoice email, then it says which street the work was at
- [x] Given the three reads, then only the API can call them, as before, and the log has no name, address or phone

## What a tech keeps, before they start (B962)

Picture 24. The offer has said it since B900.

- [x] Given the tech's job with a price told, when they open it from Accepted on, then "You keep $56" stands under the price in green, split by the API with no parts
- [x] Given no price, an owner's own job or no answer, then the row is not there and nothing says an error
- [x] Given a tech before Arrived, then only the preview answers: closing the job still needs Arrived
