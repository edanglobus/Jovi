# Acceptance: send a job by link

## Sending

- [ ] Given a job with no tech, when the owner sends it to a new name and phone, then the person is saved, the link comes back once and the job waits for an answer
- [ ] Given a saved outside tech, when the owner opens Send by link, then they are listed with their last share filled in
- [ ] Given WhatsApp or Text, when it is pressed, then the owner's own app opens with the number and message, and nothing is sent by us
- [ ] Given the message, when it is read, then it has job type, city and ZIP, time and link, and no customer, street, price or share
- [ ] Given the phone of an active member, when it is typed, then the answer is 409 `already_member`
- [ ] Given a done, canceled or taken job, when a link is asked, then the answer is 409 `job_not_open`
- [ ] Given the same `Idempotency-Key` twice, when it is sent, then only one link works
- [ ] Given 60 links in a day, when one more is asked, then the answer is 429 and nothing is saved

## Opening and accepting

- [ ] Given a live link, when it opens, then it shows job type, area, time, length and share, and no customer, address, notes or price
- [ ] Given a link preview robot, when it reads the page, then nothing changes
- [ ] Given a preview robot or another browser opened the link first, when the tech opens it and presses Accept, then the job is theirs
- [ ] Given the page sets its cookie, when it is read, then it is `HttpOnly`, `Secure`, `SameSite=Lax`, on `/j`, and the database holds only its hash, from Accept on
- [ ] Given the right 4 digits, when Accept is pressed, then the job is accepted by that person with that share and the owner gets "job taken"
- [ ] Given wrong digits, when Accept is pressed, then the page says how many tries are left; after 5 the link stops
- [ ] Given Accept was saved and its answer got lost, when it is pressed again in the same browser, then the job page shows
- [ ] Given a browser that keeps no cookie, when Accept is pressed, then nothing changes and it says to open the link in Safari or Chrome
- [ ] Given two people press Accept at once, by link or in the app, when both arrive, then one gets the job and the other sees "Someone else took this job"
- [ ] Given Not this time, when it is pressed, then the owner sees who said no and the other links still work
- [ ] Given a job for later, when its start time passes, then an unanswered link has ended; a job for now, 2 hours after it was made
- [ ] Given an accepted job, when its start time passes, then the page still works
- [ ] Given the last open offer ends with its link, when the owner looks, then the job needs a tech again

## Open link

- [ ] Given a job with no tech, when an open link is made, then no phone is asked and the message names no person
- [ ] Given an open link, when it opens, then it asks for a name and phone, has no Accept, and shows no customer, address, notes or price
- [ ] Given I want this job, when it is pressed, then the owner gets a notice and sees the name and number, and the job still needs a tech
- [ ] Given the owner gives the job to one of them, when it is saved, then the job is theirs, their own link comes back once, and the others see "Someone else took this job"
- [ ] Given a person typed another one's number, when they get the job, then their page shows no customer detail, and only the link sent to that number opens it
- [ ] Given the personal link was not used yet, when the owner looks, then it says "Not opened yet"
- [ ] Given a new, a saved, a member's and a repeated number, when each asks, then the page answers the same
- [ ] Given a saved person's name typed with another phone, when the owner looks, then it says "New number"
- [ ] Given a withdrawn ask, when the 20 are counted, then it counts; and 5 asks in a minute make one notice
- [ ] Given `job.assign` without `team.manage`, when reading asks or giving the job, then the answer is 403
- [ ] Given a job was given and its link not opened for 2 hours, or the job's start came, when the timer runs, then the owner gets `job_stuck`, once
- [ ] Given too many asks from one IP on one link, when one more comes, then it is refused and nobody is added
- [ ] Given a stopped open link, when the owner gives the job to one who asked, then it works
- [ ] Given a tech accepts in the app while people wait, when the owner presses Give job, then the answer is 409 and nothing changes
- [ ] Given the number of an active member, when the owner gives the job, then it is assigned in the app and no link is made
- [ ] Given 20 asks, or a second ask from the same browser or phone, when it is sent, then no new person is added
- [ ] Given a typed name with HTML or a link, when any screen, notice or message shows it, then it is plain text
- [ ] Given 7 days after the job was taken, when the clean-up runs, then names and phones not picked are gone

## The door for new customers

- [ ] Given a link in a chat, when the preview is made, then it shows the business, job type, time and area, and never a customer, address, note, price or share
- [ ] Given an ended or taken link, when a preview is made, then it shows no job facts
- [ ] Given an open offer, a wrong number, an open job or a job taken back, when the page shows, then there is no invitation
- [ ] Given a closed job, or a link that ended or was taken, when "Run your own business?" is pressed, then `/send-jobs` opens and holds nothing about that job or business
- [ ] Given Start your business account, when an account is made, then its source is `job-link` and no job or business is saved with it
- [ ] Given a phone 320 px wide, or a computer, when any link page opens, then nothing is cut and the main button is in reach

## Keeping the customer private

- [ ] Given an accepted link, when another browser opens it, then it shows no job and no customer detail
- [ ] Given New link, when it is made, then the old link and old browser stop, and the job keeps its status
- [ ] Given a new link on a taken job, when it opens, then it shows nothing of the job until the right 4 digits tie the new browser
- [ ] Given a link that was stopped, ran out or was given back, when the same job is sent to the same person again, then only the new link works
- [ ] Given the owner takes the job back or cancels it, when the page loads or a button is pressed, then nothing changes and no customer detail shows
- [ ] Given the job is closed, when the page opens, then it shows the money and no name, phone, address, note or field
- [ ] Given any page, when it answers, then it is never cached, indexed or framed, sends no referrer, and no log has the token, digits or cookie

## Doing the job

- [ ] Given an accepted job, when I'm on my way and then I've arrived are pressed, then the owner sees each, and the customer gets the same email as from any tech
- [ ] Given a status pressed twice, when the second arrives, then the page shows the job as it is
- [ ] Given a reason, when the job is given back, then it needs a tech again and the owner gets the notice; this link can't take it again

## Money

- [ ] Given $150.00 in cash with the tech, $12.00 of their own parts and 50%, when they check, then they keep $81.00 and give $69.00
- [ ] Given the same with the money at the business, when it is closed, then the business owes them $81.00
- [ ] Given $0.00 paid, when it is closed with a percent, then only their parts come back
- [ ] Given an odd cent, when it is split, then both sides sum to the amount, as in the app
- [ ] Given the owner changed the share after the check, when Close is pressed, then it asks again with the new numbers
- [ ] Given the job is taken back or given back, when an app tech takes it, then they get their own share, not the outside tech's
- [ ] Given Close twice, when both arrive, then there is one ledger line
- [ ] Given a closed job, when the owner settles up or corrects it, then it works as with any tech, and the page shows the corrected amounts
- [ ] Given a fixed $90.00 and $12.00 of own parts, when the customer paid $150.00, $50.00 or nothing, then the tech keeps $102.00 (B659)
- [ ] Given a fixed amount, when the job is canceled, then no line is written (B659)

## Pay agreed later

- [ ] Given a job sent with Agree later, when any page of the tech shows it, then it says the pay is not agreed yet, never a default percent
- [ ] Given it is closed with $150.00 in cash with the tech and $12.00 of own parts, when balances are read, then nothing changed and Jobs to settle shows it under Pay to set
- [ ] Given the owner then sets 50%, when it is saved, then there is one ledger line, the tech owes $69.00 and the page shows they keep $81.00
- [ ] Given the owner sets the pay before the close, when it is closed, then it is a normal job
- [ ] Given a caller without `team.manage`, when they read Money, Today or the job, then Pay to set and `pay_later` are not in the answer
- [ ] Given the owner changes the share after Accept, when the page loads, then it shows the new share and "Changed by {business}"
- [ ] Given Set pay twice at once, with the same or another percent, when both arrive, then there is one ledger line
- [ ] Given a person whose job waits for pay, when they are deleted, then the answer is 409; when they join, the line goes to the joined account
- [ ] Given the amount was corrected first, when the pay is set, then the split uses the new amount
- [ ] Given a set pay not yet settled, when it is set again, then a correction line has the difference; after settle up it is refused
- [ ] Given a settle up while a job waits for pay, when it is saved, then that job is not in it and the screen says so
- [ ] Given Insights, when a job waits for pay, then its income counts and profit leaves it out, with a note
- [ ] Given the job is taken back, when an app tech takes it, then their usual share applies
- [ ] Given an older app reads Today or Jobs, when a job waits for pay, then the lists still load

## Joining the app

- [ ] Given a closed job, when Ask for an invite is pressed, then Team shows "Asked to join", once
- [ ] Given that person joins with the owner's invite, when they open the app, then their past jobs and open balance are there, and no old ledger line changed
- [ ] Given the open balance moves, when both lines are summed, then they are zero
- [ ] Given an open job by link, when that person joins, then it is refused until the job is closed
- [ ] Given a past job is corrected after joining, when balances are read, then the joined account has the change and the old person has none
- [ ] Given another account with the same phone, when it joins without that invite, then it sees none of it

## Permissions

- [ ] Given a tech, when they call any outside tech or link route, then the answer is 403
- [ ] Given someone with `job.assign` and no `team.manage`, when they send a link or read shares, then the answer is 403
- [x] Given the app's accept, status, hand back and close, when their core is split out, then every test they have today still passes
- [ ] Given an erased outside tech, when a backup is restored and replayed, then the name and phone are gone
- [ ] Given an owner of business B, when they use a job, link or outside tech of business A, then the answer is 404
- [ ] Given two businesses with the same phone saved, when either reads its list, then nothing tells about the other
- [ ] Given a signed-in caller, when they reach a page function in the database, then it refuses (42501)
- [ ] Given an outside tech, when anything reads their permissions, then they have none and can't log in

## Out of scope

- See `shape.md`
