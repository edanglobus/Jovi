# Shape: the Servlex look, whole app

Edan approved the look on 2026-12-28 ("Yes, plan the build"). Pictures and rules: `design/v4/servlex-look/README.md`. Decision on the switch: ADR 0028.

1. **Who**: an owner with a customer on the phone, a tech in a van with one hand free
2. **The one question of Today**: what needs me now? **Of the job page**: what is the next step?
3. **The one action**: the button in the blue card; the button at the bottom of the job page
4. **What must not change**: who may see what, money math, words in the glossary, offline closes, one job once on Today

## The app stays ready to release

The pilot runs on the look of today, and fixes for it must go out any day. So:

- Every new page sits behind one setting, `EXPO_PUBLIC_NEW_LOOK`: `off` (default), `choice` or `on`. `choice` adds "New look" to Me > Appearance
  and to the web's Settings > Appearance, saved on that device
- The pilot stays on `off` until a whole stage is done and seen on a real iPhone. Then it gets `choice`, so the owner can go back in one press
- **A stage is whole or it is off**: no page of a stage shows before all its pages are done. A page not rebuilt yet keeps today's layout with the
  new colors, so the two never clash
- Only the page and its parts are written twice. Data, rules, words and the API are shared, so a fix there is made once. A fix to an
  old page's layout is also made in its new page, if that one exists
- New API fields are added, never changed, so an older app keeps working
- The old pages are deleted in one row at the end (B920)

## What the app has and what is missing

| On the screens                                      | Today                                         | Needed                               |
| --------------------------------------------------- | --------------------------------------------- | ------------------------------------ |
| Jobs by step, late, needs a tech, coming up         | `getBoard`                                    | -                                    |
| Booked, Paid so far                                 | `totals.bookedCents`, `revenueCents`          | -                                    |
| **Left for you**                                    | nothing                                       | B897                                 |
| Tech: jobs done, You made, Free from, Cash with you | own week, `getMySchedule`, balance            | -                                    |
| Offer: job type, time, town, distance, clash        | `listMyOffers`, `getMySchedule`               | -                                    |
| **Offer: what the tech keeps, of what price**       | nothing                                       | B898                                 |
| **Undo right after Take it**                        | only Give job back, which ends the offer      | B898                                 |
| Undo after I can't                                  | -                                             | The app waits 5 seconds, then asks   |
| Who is free first, "I'll take it"                   | `getFreeTechs`                                | -                                    |
| **Job history**                                     | saved in `jobs.job_events`, no route reads it | B901                                 |
| Customer by phone, last address, last price         | `lookupCustomer`, search                      | -                                    |
| Price to say                                        | the job type's price                          | -                                    |
| **Find across jobs, customers and actions**         | two searches                                  | B911, invoices when they have a list |
| "What a customer said"                              | nothing, reviews are on Google                | Not planned                          |

## API of stage 1

- `GET /v1/board` (B897): `totals.leftCents`, whole cents or null. The business's part of the jobs that start today: done jobs with their saved
  split, open ones with the price before tax, their tech's percent and the parts typed so far. An owner's own job counts whole. A job with no price counts 0.
  Null without both `balance.view_all` and `balance.view_own`
- `GET /v1/my-offers` and `GET /v1/jobs/{jobId}/offer` (B898): `priceCents` (null: no price yet), `keepPercent`, `keepCents` (null with no price), and with no price
  `usualKeep` (the middle half of the last 20 done jobs of this type in a year, times their percent, opened to the next $5; null under 5 jobs). Rounded by
  `packages/shared` split, as the close does. Still never the street, notes, answers or the customer
- `POST /v1/jobs/{jobId}/accept/undo` (B898): `{ businessId }`, access `job.accept`, answers the offer, open again. The app offers it for 5 seconds, the API
  takes it until 30 seconds after the accept. 404 `not_found` (not the caller's job), 409 `undo_too_late` (time passed, or the job moved on).
  Others who had the offer have it again, not one who said no or left. The office gets "gave a job back", as it was told the job was taken. Links sent to people
  outside the business stay ended. A repeat answers the same
- `GET /v1/jobs/{jobId}/history` (B901): access `job.view_all`, newest first: `{ at, to, byName }`, `byName` null when nobody or no longer known. No GPS point.
  404 `not_found`

## Before B899 starts

Merge the held PRs first: #1054 changes 30 files of the tech's job page, #1056 the bell and Today's reminders, #1048 and #1097 the shell, #1118 only CI.

## Small choices of B899

- The blue card says the person's own job when it comes before the first job with no tech, as in `3-owner-does-jobs.webp`
- Paid so far leaves out a job whose invoice still waits (`totals.paidCents`, B923); an older API sends none, then it is what was closed
- No jobs ahead keeps the same three numbers (Booked, Paid so far, Left for you) as the rest of the day
- A day with no job at all shows no numbers: three zeros say nothing
- A person's own open job opens the page they work on it from (On my way, I'm here, Close), so there is no Next job card. B902 draws that page
- Two businesses: one blue card with the most urgent thing of both, then each business's own counts and jobs
- Needs you (not closed, a question, a balance, unpaid invoices) and canceled jobs stay as groups; "Your techs" is not on this page, as approved
- The board never holds a customer's phone: it is read every few seconds. Call customer reads that one job when it is pressed
- The held PRs were not merged first: the new pages are new files, so those PRs' features come in when they merge

## Small choices of B900

- A yes that came too late: the card itself says "Taken. Someone else said yes first." with OK, no message over the page. A job that is taken while they look at it goes by itself
- An offer that leaves the list for another reason (canceled, sent to nobody) only goes. The API is asked once why it left
- The no waits 5 seconds and is kept on the phone. It is sent with the next read of the offers, and forgotten when the job was offered again since
- No connection: the offline bar stands on top as on every tab, and "No new offers now. They show when you're back online." is in the offers' place
- Take both counts an hour for the offer: it does not say how long the job takes
- A yes that gets through while a no still waits sends that no at once: one toast, and the job they took says it
- An owner who sends a new job and takes an offer within 5 seconds sees the job's message first, over the offer's Undo
- A sooner offer that comes in while they look goes before the one in front, which stays where it is: nobody takes the wrong job
- An offer's time is in the zone of its business when the schedule knows it, else the phone's
- "Cash with you" on a quiet day is left out: no read has it (a balance is what is left between the two). It can come with the Money row
- Done jobs show their type and time, not the address: a tech's contact with the customer ends at close
- The next job's buttons (On my way, Call, Do it now) moved: Open leads to the job page, and a swipe on a later job has Call customer, Directions and Do it now. B902 and B903 put Do it now on the job page too
- The numbers and the card leave out what is not known (pay that can't be read), and never count part of it
- The owner's Today has the same offers and the same Taking jobs row

## Small choices of B902

- Close the job is the big button once the tech is there (as today). Before that it is "Call Dana", and Close job waits at the end of the first tab. No phone number of the tech: no big button
- "Late" comes from the API (`lateSince`, the rule of Today), so the page and Today never say two things. The tech's phone is only for who manages the team
- History is the job's own timeline, which the page has already: no second read. A job someone in the office gave reads "Sam gave it to Dana", one the tech took "Dana said yes". A tech who left has no name, so the step says itself
- The time on a step is of whoever has the job now: a job that moved to another tech starts its line again
- Who can take it stays on the page: Give does not close anything, and a tech who is busy asks first, as the sheet does. Five show, then "Show N more"
- No price: Money says "No price yet" and what the tech keeps in percent. No amount is made up
- Parts and photos come with the close, so an open job's tab says when. A closed one shows what the parts cost by who paid, and its photo
- A closed job is the same page: all steps passed, when and by whom under the name, "Fix the amount" as the button for who may. "Nice work" stays on the first tab. The receipt (sent, waits, failed) stands over the steps in History
- A job from a file keeps its page: it has no steps and no split
- The owner's own job has its steps to press in B903, with the tech's page: the same buttons
- Copy all stays under the facts; the address and the phone are copied by a press on their row

## Small choices of B903

- The answer to "How did Lucy pay $160?" closes the job, as drawn: no second button. Who has the money follows how they paid, as today (cash: the tech; card: the business). Parts that cost more than the job still ask first
- The sheet has a second row, "Photo, note or email": without it nobody would look for them behind "The amount was different". Both rows and that link open the full form of today, so nothing is saved in two ways. Parts used opens it at the parts
- No price told, or a tax rate that can't be read: the full form opens at once, because there is more to say than how they paid
- What the tech keeps shows before the answer, because it is the same however the customer paid. Saved with no signal, "You give the business" shows only when the split was asked for the same payer
- The blue page adds one line under what is yours: who gives whom, which the page of today says. A loss and zero have words, never a minus or a big $0.00
- An owner who closes a tech's job, and "The customer canceled", keep the form and the short page of today: they have more to answer, and nothing is theirs
- "Do it now" of a later job stays a swipe on Today and the owner's Time row
- "Business stock" for who paid a part is now "The business": no page names stock before Inventory is built
- A close that waits says "The close is saved on this phone", not "The job is closed". One the API refused says "The job is not closed", with no money on it
- The question doesn't show the saved customer email, so it doesn't send it either (the API has it already). The full form shows it and sends it
- While a move or a close waits on the phone, Change, Do it now, Close job and Cancel job leave the owner's own job: the API doesn't know yet where the job is
- Android: the question stands over the job page. Whether TalkBack can still reach the page behind it is checked in B906

## Small choices of B905

- The panel shows everywhere a job opens (Today, Jobs, Calendar, Customers, Team), so it changes there at once when the look is on
- A job a tech has: the button calls them until they arrive, then closes the job. Close the job stands beside the call all the time, as today
- The owner's own job: On my way, I'm here, then Close the job, which asks one question in the middle of the screen, as the small questions do. The answer closes it.
  Parts used, Photo or note and "The amount was different" open the full form of today, so nothing is saved in two ways
- No price, a tax rate that can't be read, a tech's job (closed by an owner, or by the tech with a web login): the full form opens at once, because the split
  and who has the money are part of it. A form that opened stays, also while a price is typed. What was typed and kept brings the form, never the question
- The blue card leads the panel in place of a page of its own: beside the jobs a page would hide them
- What just happened (a failed send, a cancel, a step not saved) stands over the tabs, so no tab hides it
- Kept from today's panel: how long the job takes (after its time), who was asked, the usual price range when no price was told, and the day a job closed
  early was planned for (its Time)
- Parts and photos of an open job say when they come. A closed job's parts cost shows for who may see the split
- An imported job keeps today's page in gray cards: it has no steps and no split
- The small questions (cancel, fix the amount, change a tech on the way) are redrawn in B928

## Small choices of B910 (Jobs)

- One row is two PRs: Jobs (B910), then Calendar (B932)
- The API lists what needs the owner first, whatever its day. The page puts today's and later ones in their own day, as drawn, and keeps "Needs you" only for
  what an earlier day left. A day's number is left out while it can't be known from what is read
- Done jobs of today show at the end of today, not behind Show: the line is short, and Not paid and How was it paid are read there
- In progress, Needs you and Canceled have no pill: the days and the step cells say it. They are in Filters, and one that is on, also from a link, gets a pill of its own
- Call in a line went to the job's panel, where it is the main button of a job its tech has. The money of each day, the total and what is still to do went, as drawn:
  the foot has what was paid and what is not. "In 50 min" and how long a tech drives went too: the time and the step are in the line, Today says what is soon
- A tech is changed in the line, as on Today (`useGiveJob`, `TechPick`, `GiveCheck` now live in the jobs feature). The question about a busy tech
  says when, not with whom: this page doesn't read the calendar
- Canceled is gray here: red is for what still needs somebody

## Small choices of B932 (Calendar)

- The picture has seven days and no way to another week. The arrows, Today and Day / Week stay over it: planning past Sunday is daily work. The arrows move a week,
  as the day is one press away
- The seven days start today, not on Monday, as the Week does now: a Sunday shows what is ahead
- One read of seven days for both views, so another day opens at once and the counts are always of the same moment as the blocks
- Assign, Call and Move went from the blocks, as drawn: the whole block is one button and the job's panel has all three. A job as short as half an hour then fits its three lines
- A tech's head keeps "2 jobs, free until 1:00", which the picture doesn't show
- The legend under the Week went: each card says its step
- A done job says "Done, 10:15 AM" and no start, as its block ends when it was closed
- "Offered to 2 techs", "In 50 min" and "On the way for 20 min" went from the blocks: the panel says who was asked, Today says what is soon. With Assign gone from a block,
  so is the dashed picture of where the job would land: the panel says who is free then
- A canceled job shows, light, and is not counted: a day with nothing else is free

## Small choices of B913 (Money, Insights and the colors of every page)

- The cards and tables of `@jovi/ui/web` take the new colors themselves (`flat:` in `styles.css`), so every page of the web changes at once and only pages
  drawn with another layout get a component beside the old. Over a picked drawing they stay white cards: words must be readable there
- Tiles that are pressed to choose (New job, the first setup) wait for the rows that draw their pages (B908 and stage 3)
- Insights holds more than its picture. It keeps every card, only the colors changed
- Money is the picture: two groups, then past settle-ups. Expenses is not approved, so there are two tabs. "Settle-up day is Friday" is left out: the page doesn't read it
- Kept though not drawn: Jobs to settle, questions from techs, techs with $0.00. Look back keeps its two links, as Money can't show what Insights reads

## Small choices of B915 (Customers and Team)

- Both keep their tables and columns: the pictures show less (no jobs count, share or balance), and an owner reads those there today
- "Papers" and "Owes you" of a customer are left out until the API reads a customer's invoices; "Add a customer" too, as a customer is made with their job
- Team reads the board of Today for the live line, once a minute while the page is seen. It is an extra: with no board the page is whole
- A tech's Van tab waits for Inventory. Notes, access and erase are under More; the share is under Money
- "Coming up" is every job still open, also one whose time has passed: it still needs somebody
- A customer's two parts hold the jobs loaded so far, 25 at a time: an open job older than those shows after "Show more jobs"
- A tech at one job and late to the next: the line names the one they are late to. Off today wins over a job's step, but not over late
- Save share is in the footer of every tab, so a failed save is said over the tabs. With no connection the lines go back to the phone

## Small choices of B914 (Customers and Team on the phone)

- "Papers", "Owes you" and a tech's Van tab wait, as on the web. The third number is Last job
- A row of Team has no share: it is on the tech's page, under Money
- The board comes from the route: its door leads back to Team

## Small choices of B908 (New job)

- Who: an owner with a customer on the phone. The question: who can go, and when? The one action: a press on a free spot. What must not change: the draft,
  the order of the calls, every refusal, and what the API gets
- The form's rules are today's (`useNewJob`, `useWho`); only what is drawn is new. So the two looks can never send different jobs
- A free spot is the first time a tech is free for as long as this job takes, on the quarter hour. A tech who is free this minute says "Free now", and the job
  stays a job for now; any other spot is a job at that time. The picture shows 12:30 with "Now" picked: that would send a busy tech
- A spot moves only by When and the job type, not by the last press, so two techs can be compared
- Offers to several techs and to everyone free are not drawn, but owners use them daily: a press on names picks several, no press is everyone free
- The main button keeps today's words: "Assign to Mike" is a job Mike gets at once, "Send to" is an offer
- The price is a field, not a number with Change: a job type has a usual range, not one price. "From last time" for the note waits until the API reads it
- Under 1000 px the day has no room beside the form: the list of today's form is there
- In "Your day" the free hours that passed are not drawn: nothing can start there. A gap too thin for a word, beside a short job, isn't either
- A number from abroad can be whole before its end, so its fields come after a short pause. The fields stay once they came
- Late at night a job may end after midnight, so "Free now" is there at 11:30 PM
- The first setup's "add your first job" keeps today's form until its page is drawn (B930)

## Small choices of B911 (Find on the web)

- Who: an owner with a customer on the phone. The question: which job or customer is this? The one action: type and press Enter. What must not change: who may see what
- It reads what the lists read (`searchJobs`, `searchCustomers`), so it finds what they find. No new API
- One business is asked, the one Jobs shows, so a row never opens on the wrong business
- Open jobs before closed ones: a call is almost always about a job that is still on
- The row is marked from the start, so typing and Enter is enough. While it looks Enter waits, else a fast hand opens New job in place of the job
- Actions are New job and the pages. More of them (add an expense, invite a tech) when their pages can be opened by a link
- The phone's Find is a row of its own (B934), with the other phone pages after the iPhone test

## Small choices of B916 (Settings and notifications on the web)

- Who: an owner who changes one thing and leaves. The question: what is saved now? The one action: Edit beside it. What must not change: tabs, order, words and what a row saves
- The picture's tab names (You, Look) are not taken: Edan asked for colors and style only, and the words are the phone's too
- What customers see stays white in Dark: it is their paper
- A notice's color is what it asks: orange somebody is needed, red something is late or failed, blue taken or changed, green done, gray only to know. The words say it as well
- Now is the last hour, also over midnight
- My account needed nothing: it is made of the shared cards
- The phone's pages are a row of their own (B935), after the iPhone test

## Small choices of B930 (Estimates and invoices on the web)

- Who: an owner who sends a price or asks if it was paid. The question: what is it, and was it paid? What must not change: fields, words, order of the buttons and what each one does
- Edan asked for colors and style only, so the picture's list of invoices, "They paid me" and the customer's view beside the form are not built: the list is a new section Edan has not chosen
- An estimate has no paper on this page today, so it stays a table
- The phone's pages are a row of their own (B936), after the iPhone test

## Small choices of B919 (Empty and error pages on the web)

- Who: an owner on the first day, or one whose page broke. The question: is something wrong, or is there just nothing yet? The one action: the button beside the words
- The errors keep their own words ("Jobs couldn't load"), not the picture's "This one is on us": with no connection it isn't
- The calendar keeps its small line over the empty week: a picture would push the week out of the window
- Pictures are webp of 20 to 40 KB, asked for only when shown. The first load grows by their addresses only
- The page not found keeps "or the page was moved": a job is never deleted, only canceled
- "Find a job or a customer" on the page not found is the menu's Find; no second button for it
- The phone's pages are a row of their own (B937), after the iPhone test

## Small choices of B917 (Log in and the first day on the web)

- Who: an owner who comes in the morning, or one on the first day. The question: is this the right place, and how do I get in? What must not change: who gets in, the checks, the limits and the words of the errors
- The setup keeps its steps, one kind of work and the title over the picture. The drawn two steps with several kinds of work need a change in what the API makes from them, and Edan asked for colors and style only
- Bax leaves these pages in the new look, as the picture says; the setup never had him
- "Forgot password?" and the fields stay: the phone number is optional and useful to the team
- The button stays under the code for a try that failed. A new password's code has no such step: the password comes after it
- The page an invite opens keeps its cards. Its phone version and the phone's pages are a row of their own (B938), after the iPhone test

## Small choices of B928 (Small questions on the web)

- Who: an owner who is about to do something that can't be taken back. The question: what happens if I press? What must not change: words, order, which button is the main one, what each one does
- The reasons for a cancel stay the app's four: they are kept with the job and counted in the export
- Fix the amount, a photo and "You answer a tech" are not new here: they are the drawers and the preview of today in the new colors
- The phone's questions are a row of their own (B939), after the iPhone test

## Small choices of B921 (Import and Compare months on the web)

- Edan asked for colors and style only: the words, the steps, the menus and the table's rows stay. "The month before" as a button and the two bars over the table are not taken
- The web for techs, for an owner with no techs and in a phone's window need nothing here: they are the pages of today in the new colors, checked at 390 with each row
- The emails (picture 20) are a row of their own (B940): customers get them, so there is no setting to hide them behind

## Small choices of B931 (loading, no connection and messages on the web)

- The words stay: "You're offline", "Retry connection", "Change". The picture's "Undo" is not taken: the API has no undo of an owner's Assign, and Change opens the same choice
- The message stays at the start of the page, as an open job and its buttons are at the end
- Sending is the button's own spinner, as it is
- The phone's part is B941

## Found by the last check of B917 and B919

- Edit beside the emailed code is off while the code is checked, in both looks: pressed then, the answer came to a form that was gone
- Setup's steps keep the plain "did not load" with Try again: they stand beside the blue picture, so a second one is too much

## Small choices of B927 (choose several jobs on the web)

- No new API (B926 is dropped): one job's own calls run once for each, so rights, history, messages to techs and the questions before a move are the ones that are tested already
- A tech who is busy then, or a job whose tech is on the way or there already, is asked about one by one. Nothing is given "anyway" to many at once
- A closed job goes to nobody: Give to then says how many can go ("Give 1 to"), the rest stay chosen
- Change time and Export of the picture wait: many jobs at one new time is rarely wanted, and Insights has the export
- Boxes show only where a job is one line (from 840 px of list); Today, invoices and the phone have none yet

## Small choices of B942 (the menu of the right mouse button)

- It holds only what the line, or the open job, does too: Open, Assign or Change tech, Mark paid, Copy the address, Choose, Cancel this job. Nothing is only there
- Change tech opens the line's own list, which asks who is free at that moment
- Call and Change time of the picture wait: the list has no phone numbers, and the time is changed in the open job
- A long press on a phone stays the phone's own. Shift+F10 opens it from the keyboard
- A cut name or address shows whole after a moment of hover. The job on the team's day has had its words since B904
- A span of days is B945

## Small choices of B944 (ask several techs from a line)

- One press on a name still gives the job at once, as it is live today. "Ask several" under the names turns the same list into boxes; the picture starts with the boxes, which would make the everyday case longer
- Only for a job with no tech, and only where two or more can be asked. Who is off that day is not in it, nor the person who asks: I'll take it stands one step before
- Who takes no jobs then is left out by the API (`only: taking_offers`), and the message counts who was really asked
- No answer, then the same names again: the same key, so nobody gets two pushes

## Small choices of B918 and B940 (what a customer opens and gets by email)

- Who: a customer on a phone, in a hurry. The questions: how much, for what, who do I call? What must not change: the links, who may open them, what a
  press saves, the postal address and the Unsubscribe link of every customer email
- Edan said yes on 2026-12-29 ("Yes move them to the new design"). Customers get them, so there is no setting to hide them behind
- The words are those of pictures 10 and 20 where the app has the facts. An email says "Estimate E-1007" as the app does
- Left out, as the API does not have it for these emails: the customer's name in four of them, how a receipt was paid and its lines, the job of an invoice,
  the phone in a receipt, "on the way" and a review request. They need a change in the database's answers and are a row of their own (B946)
- There is no invoice page and no receipt PDF in the app, so "How to pay", "See how to pay" and "Save the receipt" are not taken
- Under every email: how to ask, by what the customer can use. A reply only when the business has an address for it
- "Unsubscribe" stays, not "Stop these emails": a receipt still comes after it, and mail apps use the same word
- The invite says neither who invited nor the percent (#539), so the business wants you, not Sam. Bax leaves it, as the picture says
- The invite does not say "You say yes to the ones you want": an owner may also give a job with no question
- "Call" is a gray pill, not a blue link: no Servlex blue on customer pages
- The pages of a job by link are for techs. They keep their blue and take only the new grays
