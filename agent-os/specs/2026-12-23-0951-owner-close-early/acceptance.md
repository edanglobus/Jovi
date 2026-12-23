# Acceptance: an owner closes a job before Arrived (B508)

Each line becomes one test with the same words. Olive is the owner, Ann a tech without
`job.view_all`. "Closed early" is closed as done from `accepted` or `on_the_way`.

## Close

- [ ] Given Ann's accepted job, when Olive closes it as done, then it is done with its money, Olive as closer and the real close time
- [ ] Given Ann's on the way job, when Olive closes it as done, then it is done with its money, Olive as closer and the real close time
- [ ] Given an accepted job closed early, then it has one new event, accepted to done, by Olive with no GPS point, and no on the way or arrived event
- [ ] Given an on the way job closed early, then it has one new event, on the way to done, and no arrived event
- [ ] Given Olive is the job's tech, when she closes her own accepted job as done, then it is done and the ledger move is hers
- [ ] Given a new or offered job, when Olive closes it as done, then the answer is illegal and nothing is saved
- [ ] Given a done or canceled job, when Olive closes it as done, then the answer is illegal and no second move is written
- [ ] Given Ann's accepted job, when Olive posts a done close, then the answer is 200 with the job done and the split
- [ ] Given a new job, when Olive posts a done close, then the answer is 409 `illegal_status_change`

## Preview

- [ ] Given Ann's accepted or on the way job, when Olive asks for the preview, then it answers Ann's percents and writes nothing
- [ ] Given Olive's own accepted job, when she asks for the preview, then it answers ready
- [ ] Given a new, offered, done or canceled job, when Olive asks for the preview, then the answer is illegal
- [ ] Given an accepted job, a preview and a close with the same amount, parts and method, then both have the same split

## Money

- [ ] Given Ann at 35%, $200.00 in cash and a $40.00 part Ann paid, when Olive closes the accepted job, then Ann's share is $96.00, the business's $104.00, and one ledger move of -$104.00 is Ann's
- [ ] Given the same job paid by card, then the one move is +$96.00
- [ ] Given $0 and no parts, when Olive closes an accepted job, then it is done with one move of 0
- [ ] Given parts above the amount and no confirm, when Olive closes an accepted job, then the answer is 409 `parts_above_amount_not_confirmed` and the job stays accepted
- [ ] Given a job closed early, when Olive corrects the amount, then the split and the ledger follow as for any done job

## Retry and races

- [ ] Given an accepted job closed early, when the same key and body come again, then the answer is the same and there is one event and one move
- [ ] Given two closes of one accepted job with different keys held at the job row, then the first gets 200, the second 409, and there is one move
- [ ] Given Ann's move to on the way waits at the job row behind Olive's close, then Ann gets 409, no event is written and no `JobMovedOnTheWay` row
- [ ] Given Ann's own close waits at the job row behind Olive's close, then Ann gets 409 and there is one move
- [ ] Given the job was taken back and is new, when Olive's close arrives, then the answer is 409 and nothing is saved

## Messages

- [ ] Given a customer with an email, when an accepted or on the way job is closed early, then no `JobMovedOnTheWay`, `JobDone` or review request is written
- [ ] Given an early close with `customerEmail`, then the email is saved on the customer and no receipt is queued
- [ ] Given an on the way email not sent yet, when the job is closed early, then it is skipped as stale
- [ ] Given Olive closes an arrived job, then the receipt and the review request are queued as before
- [ ] Given another person with `job.view_all`, when Olive closes early, then they get one `job_closed` and Olive none
- [ ] Given an on the way job with a stuck alert waiting, when it is closed early, then the alert is skipped and nobody is told

## Numbers

- [ ] Given one job closed from arrived and one closed early in the same month, then the month's jobs and money and the owner's Insights count both alike
- [ ] Given a job closed early, when its detail is read, then the timeline has only the steps that happened
- [ ] Given a job closed early, then it is no longer late, stuck or in Needs you

## The database door

- [ ] Given an accepted or on the way job, when its status is set to done outside `jobs.close_job`, then the database rejects it with 23514
- [ ] Given `service_role` sets `jobs.closing_early` itself, when it sets an accepted job to done, then the database rejects it
- [ ] Given a job closed early, when another accepted job is set to done in the same transaction, then the database rejects it with 23514
- [ ] Given the new functions, then no app role may run them

## Permissions

- [ ] Given Ann's own accepted or on the way job, when Ann closes it as done or asks for its preview, then the answer is illegal and nothing is saved
- [ ] Given Ann's own arrived job, when Ann closes it as done, then it closes as before
- [ ] Given another tech's accepted job, when Ann closes it or asks for its preview, then the answer is not found
- [ ] Given a caller with `job.view_all` but no `job.close`, when they close an accepted job or ask for its preview, then it is refused
- [ ] Given an accepted job of business A, when the owner of business B closes it or asks for its preview, then the answer is not found and nothing is saved
- [ ] Given Ann's accepted job, when Ann posts a done close, then the answer is 409 `illegal_status_change`

## Web, after PR 784 is merged

- [ ] Given an accepted or on the way job, `job.close` and `job.view_all`, then Close the job shows and opens the form with its split
- [ ] Given an accepted or on the way job and no `job.view_all`, then there is no Close the job
- [ ] Given a new or offered job, then there is no Close the job
- [ ] Given the form is open on an accepted job, when the tech moves it to on the way or arrived, then the form and what was typed stay and it can still be closed

## Out of scope

- An owner close on the phone (needs a screen and a design, see `shape.md`)
- Telling the tech that the office closed their job; reopening a done job
- Changing customer canceled or Cancel job
- How the phone's offline list words a move that came after the close
