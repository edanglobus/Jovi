# Acceptance: pass a job to another business

## Connecting first (Edan, 2027-01-02, B1038)

- [ ] Given two businesses that are not connected, when one sends the other a job, then 404 and nothing tells that the other exists
- [ ] Given an invite, when the other side accepts it, then both see each other as connected, with the usual split
- [ ] Given an invite that was declined, ended or used, when it is accepted, then it is refused
- [ ] Given a caller without `business.manage`, when they invite, accept or end, then 403
- [ ] Given either side ends it, when a job is sent, then it is refused, and open jobs and the balance stay
- [ ] Given a split changed for one job, when the next job is sent, then it has the usual split

## The first time (before 2027-01-02; the way in is now Connecting first)

- [ ] Given a job accepted by link, when Send one of your techs is pressed, then the web app opens with a one-time code and no job fact in the address
- [ ] Given the code, when it is used twice, after 30 minutes or from a page another browser accepted, then it is refused and the job stays on the page
- [ ] Given someone with no account, when they make one and a business, then the same job is waiting to be put in it
- [ ] Given a caller without `job.assign` and `team.manage` in the business, when they put the job in it, then 403
- [ ] Given the job is put in a business, when both apps are read, then the receiver has its own job with no tech and the sender still has it accepted
- [ ] Given that, when the link page opens again, then it says where the job is and shows no customer detail
- [ ] Given I'm on my way was pressed on the page, when the job is put in a business, then 409 and nothing changes
- [ ] Given the sender's own business, when the job is put in it, then 409
- [ ] Given the same `Idempotency-Key` twice, when it is sent, then there is one copy

## After that

- [ ] Given a linked business, when a job is sent to it, then it is in their app, its assigners get a notice and no link is made
- [ ] Given that offer, when it is read, then it has type, city and ZIP, time, length and share, and no customer, street, notes or price
- [ ] Given a tech of the receiver, when they read offers, then they see nothing before their owner accepts and gives it out
- [ ] Given two businesses, or a business and a tech, accept at once, when both arrive, then one has the job and the other gets 409
- [ ] Given a phone of a business owner that is not linked, when a job is sent to it, then the answer is a normal link and tells nothing about an account
- [ ] Given linking is stopped by either side, when the next job is sent, then it goes by link, and open jobs and the balance stay

## Doing it

- [ ] Given the receiver gives it to its tech, when the sender reads the job, then it shows the tech's first name and no pay
- [ ] Given on the way and arrived, when the tech presses them, then both jobs move and the customer gets one email, in the sender's name
- [ ] Given the tech gives it back to the receiver, when the sender reads the job, then the receiver still has it, accepted
- [ ] Given the sender changes the time or address, when the receiver's tech opens the job, then it is changed and they got the notice
- [ ] Given the receiver gives it back, when it is saved, then the sender's job needs a tech and the copy has ended
- [ ] Given the sender takes it back or cancels it, when the receiver's tech presses anything, then nothing changes and they were told not to go
- [ ] Given the sender takes it back and the tech closes at once, when both arrive, then one wins in both businesses and no lock waits on the other
- [ ] Given no tech at the job's start, when the timer runs, then both businesses get `job_stuck`, once
- [ ] Given a copy, when edit, estimate, invoice, receipt, correct amount, open link or pass on is tried, then 409 `passed_job`

## The customer

- [ ] Given an open copy, when the receiver reads Customers, search, exports, returning customers or reminders, then the customer is in none
- [ ] Given the receiver has a customer with that phone, when the job is passed, then neither changes and nothing says they are the same
- [ ] Given the job closed, was taken back, given back or canceled, when the receiver reads it, then there is no name, phone, email, street, note or field
- [ ] Given a restored backup of the receiver, when erases are replayed, then those details are gone
- [ ] Given any email about the job, when it is sent, then it is once, from the sender

## Money

- [ ] Given a service fee (B1008) on a passed job, when it is closed, then it is split like the rest (B723)
- [ ] Given $200.00 cash with the tech, $20.00 of the tech's parts, share 50% and tech 35%, when it is closed, then the receiver owes $90.00, the tech owes $117.00 and the receiver keeps $27.00
- [ ] Given the same with the money at the receiver, when it is closed, then it owes the sender $90.00 and the tech $83.00
- [ ] Given the same with the money at the sender, when it is closed, then the sender owes the receiver $110.00 and the receiver owes the tech $83.00
- [ ] Given parts paid by the receiver, when it is closed, then they come back to the receiver and not to the tech
- [ ] Given the receiver's owner does the job, when it is closed with $200.00 and $20.00 of parts, then the receiver keeps $90.00 plus the parts and has no tech line
- [ ] Given odd cents, when both splits are made, then sender, receiver and tech sum to the amount
- [ ] Given 8% tax, when it is closed, then the tax goes to the sender and never to the receiver's tech
- [ ] Given a fixed amount or agree later, when it is closed, then the receiver's tech is paid as usual and the sender's part is right or "Not agreed yet"
- [ ] Given Close twice at once, when both arrive, then each business has one line
- [ ] Given the sender corrects the amount, when both are read, then both splits follow, by new lines, also after a settle-up
- [ ] Given any number of jobs, corrections and settle-ups, when both businesses read the balance, then it is the same number with the sign turned
- [ ] Given the sender settles up, when the receiver reads Money, then the balance is $0.00 and it got a notice
- [ ] Given jobs passed both ways, when Money is read, then there are two balances and neither is mixed into the other
- [ ] Given Insights of the receiver, when a copy is closed, then profit is what it kept

## The 100% limit

- [ ] Given a share of 50% and a tech at 60%, when the job is assigned, offered or sent by link to them, then 409 `over_100_percent` with 50, and nothing is saved
- [ ] Given that tech in Who should take it, when they are picked, then the screen says 50% is the most and assigns only at 50% or less
- [ ] Given a tech at exactly 50%, when the job is closed, then the receiver keeps $0.00 and the parts sum to the amount
- [ ] Given an offer to three techs and one is over, when it is sent, then none gets it until one percent for this job is set
- [ ] Given a tech has the job at 35%, when their percent, the job type's or the business's changes to 60%, then the close uses 35%
- [ ] Given a job percent above the limit on a copy, when it is saved, then 409
- [ ] Given the receiver gave the job out, when the sender lowers the share, then 409 `passed_job_given_out`, the same answer for a tech at 10% and at 50%
- [ ] Given that, when the sender raises the share, then it is saved and the receiver gets the notice
- [ ] Given the sender lowers the share and the receiver assigns at once, when both arrive, then the two together are never over 100%
- [ ] Given agree later and a tech at 35%, when the sender sets 30%, then the receiver can't confirm, no line is written and the sender sees no reason
- [ ] Given a fixed $50.00 and a tech at 35%, when the rest is $180.00, then the tech gets $50.00, the receiver $0.00 and the sender $130.00
- [ ] Given both at 50% and an odd cent, when it is closed, then the receiver never gets a minus cent
- [ ] Given an owner who had the job is no longer an owner, when it is closed, then their share is at most the receiver's

## Permissions

- [ ] Given a third business, when it uses any id of the pass, job, offer or balance, then 404
- [ ] Given the receiver, when it reads anything of the sender, then it sees this job's facts, share and balance only, never other jobs, techs or customers
- [ ] Given the sender, when it reads the job, then the receiver's split, tech pay and tech phone are not in the answer
- [ ] Given a tech of the receiver, when they read the job, then the share between the businesses is not in the answer
- [ ] Given `jovi_api` or `authenticated`, when they read `dispatch.passes` directly, then 42501
- [ ] Given one business is closed, when the other reads the job, then its amounts and balance are still there

## Out of scope

- See `shape.md`
