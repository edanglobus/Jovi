# Acceptance: an owner closes a job before Arrived (B508)

Each line becomes one test with the same words. Olive is the owner, Ann a tech without
`job.view_all`. "Closed early" is closed as done from `accepted` or `on_the_way`.

## Close

- [x] Given Ann's accepted job, when Olive closes it as done, then it is done with its money, Olive as closer and the real close time
- [x] Given Ann's on the way job, when Olive closes it as done, then it is done with its money, Olive as closer and the real close time
- [x] Given an accepted job closed early, then it has one new event, accepted to done, by Olive with no GPS point, and no on the way or arrived event
- [x] Given an on the way job closed early, then it has one new event, on the way to done, and no arrived event
- [x] Given Olive is the job's tech, when she closes her own accepted job as done, then it is done and the ledger move is hers
- [x] Given a new or offered job, when Olive closes it as done, then the answer is illegal and nothing is saved
- [x] Given a done or canceled job, when Olive closes it as done, then the answer is illegal and no second move is written
- [x] Given Ann's accepted job, when Olive posts a done close, then the answer is 200 with the job done and the split
- [x] Given a new job, when Olive posts a done close, then the answer is 409 `illegal_status_change`

## Preview

- [x] Given Ann's accepted or on the way job, when Olive asks for the preview, then it answers Ann's percents and writes nothing
- [x] Given Olive's own accepted job, when she asks for the preview, then it answers ready
- [x] Given a new, offered, done or canceled job, when Olive asks for the preview, then the answer is illegal
- [x] Given an accepted job, a preview and a close with the same amount, parts and method, then both have the same split

## Money

- [x] Given Ann at 35%, $200.00 in cash and a $40.00 part Ann paid, when Olive closes the accepted job, then Ann's share is $96.00, the business's $104.00, and one ledger move of -$104.00 is Ann's
- [x] Given the same job paid by card, then the one move is +$96.00
- [x] Given $0 and no parts, when Olive closes an accepted job, then it is done with one move of 0
- [x] Given parts above the amount and no confirm, when Olive closes an accepted job, then the answer is 409 `parts_above_amount_not_confirmed` and the job stays accepted
- [x] Given a job closed early, when Olive corrects the amount, then the split and the ledger follow as for any done job

## Retry and races

- [x] Given an accepted job closed early, when the same key and body come again, then the answer is the same and there is one event and one move
- [x] Given two closes of one accepted job with different keys held at the job row, then the first gets 200, the second 409, and there is one move
- [x] Given Ann's move to on the way waits at the job row behind Olive's close, then Ann gets 409, no event is written and no `JobMovedOnTheWay` row
- [x] Given Ann's own close waits at the job row behind Olive's close, then Ann gets 409 and there is one move
- [x] Given the job was taken back and is new, when Olive's close arrives, then the answer is 409 and nothing is saved

## Messages

- [x] Given a customer with an email, when an accepted or on the way job is closed early, then no `JobMovedOnTheWay`, `JobDone` or review request is written
- [x] Given an early close with `customerEmail`, then the email is saved on the customer and no receipt is queued
- [x] Given an on the way email not sent yet, when the job is closed early, then it is skipped as `not_on_the_way`
- [x] Given Olive closes an arrived job, then the receipt and the review request are queued as before
- [x] Given another person with `job.view_all`, when Olive closes early, then they get one `job_closed` and Olive none
- [x] Given an on the way job with a stuck alert waiting, when it is closed early, then the alert is skipped and nobody is told

## Numbers

- [x] Given one job closed from arrived and one closed early in the same month, then the month's jobs and money and the owner's Insights count both alike
- [x] Given a job closed early, when its detail is read, then the timeline has only the steps that happened
- [x] Given a job closed early, then it is no longer late, stuck or in Needs you

## The database door

- [x] Given an accepted or on the way job, when its status is set to done outside `jobs.close_job`, then the database rejects it with 23514
- [x] Given `service_role` sets `jobs.closing_early` itself, when it sets an accepted job to done, then the database rejects it
- [x] Given a job closed early, when another accepted job is set to done in the same transaction, then the database rejects it with 23514
- [x] Given the new functions, then no app role may run them

## Permissions

- [x] Given Ann's own accepted or on the way job, when Ann closes it as done, then the answer is illegal; its preview is ready (B962: what a tech keeps); nothing is saved
- [x] Given Ann's own arrived job, when Ann closes it as done, then it closes as before
- [x] Given another tech's accepted job, when Ann closes it or asks for its preview, then the answer is not found
- [x] Given a caller with `job.view_all` but no `job.close`, when they close an accepted job or ask for its preview, then it is refused
- [x] Given an accepted job of business A, when the owner of business B closes it or asks for its preview, then the answer is not found and nothing is saved
- [x] Given Ann's accepted job, when Ann posts a done close, then the answer is 409 `illegal_status_change`

## Web (B521)

- [x] Given an accepted or on the way job, `job.close` and `job.view_all`, then Close the job shows and opens the form with its split
- [x] Given an accepted or on the way job and no `job.view_all`, then there is no Close the job
- [x] Given a new or offered job, then there is no Close the job
- [x] Given the form is open on an accepted job, when the tech moves it to on the way or arrived, then the form and what was typed stay and it can still be closed
- [x] Given an accepted or on the way job, then Close the job is the last button but not the main one, after Cancel job and Edit job; on arrived it is the main one (since 2026-12-27-0140-web-getting-around: the main one on all three)
- [x] Given the form is open on an accepted job, when the job is given back, canceled or done, then it says the job changed and the button is off
- [x] Given the form is open on Dani's job, when it is read as Mike's, also after it was new in between, then it says the job changed, the button is off, and Mike's name is never beside Dani's split
- [x] Given the form is open on Dani's job and it is read as Mike's, when the amount or the method is changed, then no split is asked and none shows
- [x] Given a form filled for Dani, who has the money, when it opens again on Mike's job, then the amount and the business's parts stay, and the method and Dani's parts are gone
- [x] Given a form filled for Dani, where the business has the money, when it opens again on Mike's job, then the method stays and the split is asked again
- [x] Given `jobs.close_tells_customer`, then no app role may run it (pgTAP)

## Out of scope

- An owner close on the phone (needs a screen and a design, see `shape.md`)
- Telling the tech that the office closed their job; reopening a done job
- Changing customer canceled or Cancel job
- How the phone's offline list words a move that came after the close
