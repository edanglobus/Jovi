# Acceptance: the business keeps its trade and "I work alone" (B537)

Each line becomes one test with the same words. "Continue" is the page's button. "Alone" is `worksAlone` true.

## Trade, API

- [ ] Given each trade, when a business is created with it, then its details answer that trade
- [ ] Given a business created with one trade, when the request is sent again with another, then the details still answer the first, and the job types are the first trade's
- [ ] Given the first request saved the business but loaded no job types, when it is sent again with another trade, then the first trade's job types load
- [ ] Given a business created with "other", when the request is sent again with plumbing, then plumbing's job types load and the details answer plumbing
- [ ] Given two requests with different trades at the same moment, then the saved trade is the one whose job types loaded
- [ ] Given a business from before (no trade), when its details are read, then `trade` is left out; when its create is sent again, then it stays left out
- [ ] Given a direct write of a trade such as "Bad Trade!", then the database refuses it

## Works alone, API

- [ ] Given a new business, when its details are read, then `worksAlone` is left out
- [ ] Given the owner sends `worksAlone` true, then the answer and the next read have true; the same with false
- [ ] Given a business that is alone, when only the name is sent, then `worksAlone` stays; when only `worksAlone` is sent, then the name, phone, address and split stay
- [ ] Given `worksAlone` true is saved, when it is sent again, then the answer is the same and no second audit row is written
- [ ] Given `worksAlone` changes, then the audit log has one row for `identity.businesses` with the owner as actor
- [ ] Given a business that is alone, when a tech is invited or joins, then `worksAlone` is still true

## Older apps

- [ ] Given an app that sends no `steps`, when an owner who is alone reads get started, then the answer has all 5 steps, counted over 5
- [ ] Given a trade this app does not know, when it reads the details, then `trade` is left out and the rest is there
- [ ] Given the API version from before calls `identity.create_business` with 4 values or `identity.update_business` with 10, then both work, with no trade saved and `works_alone` kept

## Get started, `steps=needed`

- [ ] Given an owner who is alone and never invited anyone, then the steps are job types and split, create a job, close a job, in this order, and `doneCount` counts only these
- [ ] Given alone and these 3 are done, then `allDone` is true and `show` is false
- [ ] Given `worksAlone` false or left out, then all 5 steps come, the same answer as without `steps`
- [ ] Given alone, when an invite was made (open, expired, used or replaced) or a tech is or was a member, then all 5 come, `invite_tech` done and `settle_up` open
- [ ] Given alone and the 3 done, when a tech is invited, then `doneCount` is 4 of 5 and `show` is true
- [ ] Given alone and hidden, when a tech is invited, then `hidden` stays true and `show` false
- [ ] Given alone, when the owner hides the card or confirms setup, then the answer still has all 5 steps

## Web, step 4

- [ ] Given "I work alone", when Continue is pressed, then no share is sent, `worksAlone` true is saved, then the setup is confirmed, then Ready opens with only the business in its address
- [ ] Given "I have techs", when Continue is pressed, then the share is saved, then `worksAlone` false, then the setup is confirmed, then step 5 opens
- [ ] Given the picked answer is already saved, when Continue is pressed, then `worksAlone` is not sent
- [ ] Given `worksAlone` fails to save, then the line shows, the choice stays, no confirm is sent and the page stays; when Continue is pressed again, then it is sent again
- [ ] Given `worksAlone` true was saved but its answer got lost, when "I have techs" is picked and Continue is pressed, then `worksAlone` false is sent
- [ ] Given a business that is alone, when step 4 opens or is reloaded, then "I work alone" is picked; given no answer, then "I have techs" is
- [ ] Given the business can't be read, then the error state with Try again shows and Continue is off

## Web, Ready

- [ ] Given a trade was picked, then Ready shows it, also after a reload and in another visit; given an earlier try saved another trade, then it shows the saved one
- [ ] Given a business with no trade, then there is no Trade row
- [ ] Given a business that is alone, then Ready has no Tech share and no Invited row, also in another visit, and its picture has the 3 steps
- [ ] Given `worksAlone` false or left out, then Tech share shows, also with an old `alone=true` in the address

## Get started card

- [ ] Given the web's Today, when it reads get started, then it asks with `steps=needed`; given 3 steps come, then the card shows 3, "1 of 3 done" and Start on Create a job
- [ ] Given the phone's Today, when it reads get started, then it asks with `steps=needed`; given 3 steps come, then the card shows those 3

## Errors

- [ ] Given `steps` is another word, when get started is read, then the answer is 400 `validation_failed`
- [ ] Given `worksAlone` is null or no boolean, when the details are changed, then the answer is 400 `validation_failed` and nothing is saved

## Permissions

- [ ] Given a tech or dispatcher of business A (no `business.manage`), when they send `worksAlone` or read get started with `steps=needed`, then they get 403 `permission_denied` and nothing is saved
- [ ] Given the owner lost `business.manage` after the token was issued, when they do either, then they get 403 (checked live)
- [ ] Given the owner of business B, when they do either for business A, then they get 404 `not_found` and A is unchanged
- [ ] Given business B is alone, when the owner of A reads A's get started, then A's steps are not changed by it
- [ ] Given the changed and new database functions, then only `jovi_api` may run `create_business`, `update_business` and `analytics.get_started_needed`, and no app role `identity.get_started_signals`
- [ ] Given a member, when they write `trade` or `works_alone` directly, then the database refuses it
- [ ] Given the person changes while `worksAlone` is saved, then no confirm is sent in the next person's name

## Out of scope

- The trade or "works alone" in Settings, changing the trade, a second trade
- Filling in the answers for businesses from before
- The phone's setup (B473) and any other change to the phone
- Hiding Team, Money or the tech share elsewhere for an owner who works alone
