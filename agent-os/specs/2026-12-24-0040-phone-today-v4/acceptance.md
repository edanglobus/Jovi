# Acceptance: phone Today to v4 (B352)

Each line becomes one test with the same words. (P) = from `../2026-12-22-0900-ux-review/acceptance.md`.

## The page

- [x] Given an owner, a tech, and an owner who also works jobs, then each sees the parts of `shape.md` in that order, and no other
- [x] Given an owner who also works jobs in their own business, then their jobs are not listed a second time under Later today; jobs of another employer are
- [x] Given one board, then the line reads "4 jobs, $895 booked"; with no jobs "Tue, Dec 22, an open day", by the business's own day
- [x] Given a tech, then the line reads "Tue, Dec 22, 3 jobs", "1 job", or "no open jobs", also after the last one closed
- [x] Given two boards, or a read that has not answered, then the line is only the date
- [x] Given businesses left out, no network, or a saved action the API refused, then each notice shows over the parts as before, and Dismiss works
- [x] Given a person with none of the parts, then "Coming soon" shows as before
- [x] Given anyone, then Today has no List / Calendar switch and no calendar, and uses nothing of `features/calendar` (it opens from Jobs, B506)
- [x] Given Today or the app comes to the front, then the board, offers and schedule are read at once; in the background nothing is asked

## Needs you

- [x] Given a job with no tech, a late tech, jobs not closed, a question and a balance, then each shows once, in the API's order, with the title, line and one button of `shape.md` (P)
- [x] Given a late job, then the line says "Mike is 41 min late"; on the way before its start, how long on the way and not late
- [x] Given a late job, when Call Mike is pressed, then the phone's own app opens; with no phone there is no button (P)
- [x] Given a no tech job of today, then its line has the time; of another day, the day too; with no set time, how long it waits
- [x] Given a no tech job that is urgent, sent to nobody, offered to 2 techs or passed by all, then its line says so
- [x] Given a no tech job, when Assign is pressed, then "Who should take it?" opens for it
- [x] Given 2 jobs not closed since yesterday, all Mike's, then the row reads "2 jobs not closed", "From yesterday, Mike", and Review opens Jobs; from two techs, no name
- [x] Given two boards, when Review of the business that Jobs does not show is pressed, then Job actions opens there, never the other business's jobs
- [x] Given a question, when Review is pressed, then that past job opens
- [x] Given a balance below zero, then "Dani owes $310.00"; above, "You owe Dani $310.00"; the line says "6 jobs since Fri, Dec 18", or "6 jobs" before the first settle-up
- [x] Given a balance, when Settle up is pressed, then that tech's balance screen opens and nothing is sent
- [x] Given two rows with the same button, then a screen reader hears each with its row's title
- [x] Given no rows, then the card says "You're all caught up" and there is no button
- [x] Given `needsYouCount` 53 and 50 rows, then the count is 53 and a last line says 3 more

## Your techs, Later today, Closed today

- [x] Given a tech on the way, arrived or due, then the line is "On the way to Sarah Miller, 10:30 AM", "At ..." or "Due at ..."; with no customer name, the job type and number
- [x] Given a free tech, then "Free until 1:30 PM", or "Free now" with no later job
- [x] Given a tech who is off, then "Not taking jobs"; off and on a job, the job's line adds "not taking new jobs"
- [x] Given a tech on a job or with a later one today, then a tap leads to that job; given neither, then the row is no button
- [x] Given a removed tech, then the row says "Removed person"
- [x] Given no techs, then the card says "No techs yet"; with `team.manage` the row opens the invite
- [x] Given jobs later today, then each reads "Linda Park, Smart lock install" and "1:30 PM, Carlos"; with no tech, no name
- [x] Given no jobs today, then "Nothing booked today", "Press + when a customer calls." and outline rows; without `job.create`, no "Press +"
- [x] Given jobs today but none later, then one calm line and no outline rows
- [x] Given jobs closed today, then Closed today shows them with the day's money on the band, a canceled one with no amount; given none, no card

## Job actions and cancel

- [x] Given a late, on a job or later job, when it is tapped, then Job actions opens with Open the job and Cancel job; each only when the person may
- [x] Given 2 jobs not closed, or a tech with a second open job, when the row is tapped, then Job actions lists the others too, so each can be canceled
- [x] Given another open job the person may neither open nor cancel, when Job actions opens, then it is not listed
- [x] Given Undo of a sent job, then only the board, calendar, schedule and Jobs list are read again, and no offer's distance is measured again
- [x] Given Cancel job, then the reason sheet, its sends, its answers and the "Job canceled." line work as before
- [x] Given an iPhone, when Cancel job is pressed, then the reason sheet opens only after Job actions is gone

## Offers

- [x] Given two open offers, then two cards show, newest first, with type, time, area and "Sent 2 min ago", and no address, phone, customer or price (P)
- [x] Given an offer with no time, then it says "Now"; an urgent one says "Urgent"
- [x] Given location is allowed, then the card adds "about 8 mi"; a refresh of the list measures nothing again; not allowed or failed: no distance and no question
- [x] Given an offer, when Accept job is tapped, then one accept goes out, no page opens, the card goes and offers and schedule are read again (P)
- [x] Given an offer, when Pass is tapped, then one decline goes out and the card goes, also when it was already answered
- [x] Given someone else was first, then the card goes and a line says "Job taken"; a job that is gone says the offer is no longer open
- [x] Given no network, when Accept job is tapped, then the card stays, says so, and nothing is kept to send later
- [x] Given an answer on its way, then both buttons of that card are off and the other card still works
- [x] Given a 403 on Accept, then the session is refreshed and it is sent once more, as on the offer page
- [x] Given the words of the card are tapped, then the offer page opens, and an answer there takes the card off Today
- [x] Given offers that can't load, then the words and Try again show, and the rest of Today stays

## Next job and later

- [x] Given a job on the way and two accepted ones, then the one on the way is the next job; given only accepted ones, the earliest
- [x] Given a job arrived since before midnight, then it is still the next job
- [x] Given a close or a move that waits on the phone, then a closed job is skipped and a moved one shows its saved status
- [x] Given an accepted job in 49 minutes, then "In 49 min"; over an hour "In 1 h 5 min"; passed, "Due now"; on another day, the day and no main button
- [x] Given the next job, when On my way is tapped, then the status moves once and directions open (P)
- [x] Given On my way for the first time, then the location explainer shows first; Not now moves with no point; Open Settings moves nothing
- [x] Given no network, when On my way is tapped, then the move is saved, the card shows the saved status and directions open
- [x] Given the API refuses the move, then directions don't open and the job is read again
- [x] Given on the way, then the button is "I've arrived"; arrived, "Close the job" opens the close screen; without `job.close`, no button
- [x] Given Call, then it opens the phone's app; until the job is read there is no Call and the card shows its type, time and address
- [x] Given the customer's phone was edited, when Today comes to the front or a job changed, then Call has the new phone
- [x] Given the card's words are tapped, then the job page opens
- [x] Given two later jobs today, then "1:30 PM, Linda Park", "Smart lock install"; with no name, "1:30 PM, Smart lock install" and the address, in the job's business time zone
- [x] Given a job that left the schedule or answers 404, then its name, phone and address leave the page
- [x] Given the saved schedule with no network, then the next job and later jobs show from it; with none, "You're offline" and Check connection
- [x] Given no job, then "Your next job shows here" and outline rows; an owner with a board sees no such card
- [x] Given 2 jobs open from before today, then the My schedule row says so; a tap opens My schedule

## Taking jobs

- [x] Given no offer and no next job, then the row says "You are taking jobs" with the switch on; with an offer or a next job there is no row
- [x] Given a business that is off, then its row shows also with a next job, and for an owner with a board
- [x] Given two businesses, then each has its own row with its name, and a switch changes only that one
- [x] Given the switch, when it is pressed, then one `setAvailability` goes out and the row follows the answer; a failure puts it back and says so, and nothing is kept to send later
- [x] Given it is not read or is refused, then there is no row

## Permissions

- [x] Given a tech, then `getBoard` and `getGetStarted` are never asked and nothing of another tech shows
- [x] Given `job.view_all` in business A only, then only A has a board
- [x] Given no `job.assign`, `settlement.manage` or `job.cancel` in that business, then no Assign, no Settle up and no Cancel job
- [x] Given the board, offers or schedule answers 403 or 404 after it showed, then its names leave the screen and don't come back when the next read gets no answer; the board stops asking, as before
- [x] Given the person signs out, then no offer answer, job or late switch answer of theirs is left

## Shared words

- [x] Given Jobs, then its rows and lines are the same as before, from `job-words`, and its tests pass with only their imports changed

## Seen by eye

- [x] Beside the four pictures, owner and tech, full and empty, in the PR; at 320 wide and with doubled text nothing is cut
- [x] The app's bundle stays under `bundle-limit.json`, with its size before and after in the PR

## Old lines this replaces

Only these change: `board.test.ts` (sections, empty board, card words, the unavailable read and its mark), `cancel.test.ts` "Job actions" lines
(Open the job; late rows open it), `removed-person.test.ts` (the new lines), `offer.test.ts` and `work.test.ts` `offerRows`, `phone-shell.test.ts` (Today's scroll, notices and
`TabScreen` are now in `TodayScreen`), `get-started.test.ts` where it reads `OwnerBoards`, and imports of what moved to `job-words`.
`offerFlow`, `useJobWork`, `status-point`, `close-outbox` and `saved-reads` keep every test unchanged.

## Out of scope

- B542, B436, B506, B354; closing a job for a tech; answering a question on the phone
