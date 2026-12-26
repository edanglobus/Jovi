# Acceptance: paid features per business

## Who has it

- [ ] Given a business made before this, when the migration ran, then it is on `early_access` and every feature it had still works
- [ ] Given a new business, when it is created, then it has a plan in the same transaction
- [ ] Given a plan with a feature off and a change that turns it on, when it is asked, then the answer is `taken`
- [ ] Given a plan with a feature on and a change that turns it off, when it is asked, then the answer is `not_in_plan`
- [ ] Given a change whose end passed, when it is asked, then the plan decides
- [ ] Given a feature with no line in the plan, when it is asked, then the answer is `not_in_plan`
- [ ] Given a folder in `integrations/` that is not listed as free or paid, when the tests run, then they fail

## Not in the app

- [ ] Given a feature the business doesn't have, when the owner or a tech uses any working screen, phone or web, then nothing there shows or names it
- [ ] Given the same feature, when its route is called by hand, then the answer is 403 `feature_off` and no vendor is called
- [ ] Given a route that also does something free, when the feature is off, then the free part still works
- [ ] Given any member, when they read their businesses, then each has the keys that are on, with no plan, number or price
- [ ] Given a key that is missing in that list, when a screen asks, then the feature is hidden
- [ ] Given a feature turned off while the app is open, when it is used, then the server refuses and the next read hides it
- [ ] Given something made with a feature, when the feature is turned off, then it can still be read
- [x] Given a business with no address search, when an address is typed, then there are no suggestions and no notice, and the job saves
- [x] Given a feature that is on but at its limit or paused, when its screen opens, then it is still there and says what to do (address search, B678)

## Counting

- [ ] Given 499 of 500 used, when two requests ask at once, then one is `taken`, one is `limit_reached` and 500 are used
- [ ] Given the same key twice, also at once, when it is asked, then one is counted
- [ ] Given a text of two parts and one left, when it is asked, then it is `limit_reached` and nothing is counted
- [ ] Given the vendor refused the call, when it is given back twice, then one goes back, to the month it was taken from
- [x] Given a vendor time out, when the call ends, then it stays counted (address search, B678)
- [ ] Given one session token, when 12 calls use it, then one search is counted; the 13th counts one more
- [ ] Given the last second of a month in UTC, when the next month starts, then the count starts at 0
- [ ] Given a limit lowered under what was used, when it is asked, then it is `limit_reached`
- [x] Given the day's number for all businesses is full, when a business asks, then it is `paused` and its month is not counted
- [ ] Given businesses that ask at once, when many run, then none deadlocks
- [ ] Given a usage key older than 35 days, when the daily clean up runs, then it is deleted and the month's count stays
- [ ] Given business A at its limit, when business B asks, then B is `taken`

## A job never stops

- [x] Given no address searches left, when an address is typed, then no Google call is made, the hint shows and the job saves
- [x] Given no address searches left, when a job is saved with a picked place, then it saves with the address as typed
- [ ] Given no texts left and a customer with an email, when the tech is on the way, then the customer gets the email
- [ ] Given no texts left and no email, when the tech is on the way, then the move is saved and the job shows "Tell Kevin you're on the way"
- [ ] Given a job the tech added, when nothing was sent, then that card is not shown
- [ ] Given a text that was not sent, when the limit goes up, then it is not sent
- [ ] Given photos over any number, when one is added, then it is saved
- [ ] Given the check fails, when a job moves or closes, then the move or close is saved

## What people see

- [ ] Given an owner, when they open Plan, then they see the plan, used, limit and when it starts again
- [ ] Given a feature only in a visible plan they don't have, when Plan opens, then it shows "Available in" and that plan's name
- [ ] Given a feature in no visible plan, when Plan opens, then it is not in the answer
- [ ] Given Ask us about it, when it is pressed, then the feedback form opens with the feature named
- [ ] Given 80% and 100% are passed, when more is used, then the owner gets one notice for each that month
- [ ] Given a tech, when they use the app, then no screen or answer names a plan or a limit
- [ ] Given the phone app, when a locked feature shows, then there is no price and no link to pay

## Admin

- [ ] Given an owner, a tech, or no log in, when any admin route is called, then the answer is 404 (401 with no log in)
- [ ] Given an admin with no 2-step code, or one older than 12 hours, when an admin route is called, then it is 403 `second_step_needed` and nothing is read
- [ ] Given an admin whose row was removed, when they call with a valid token, then the answer is 404
- [ ] Given the API skips its own check, when an admin function runs without the code, then the database refuses it
- [ ] Given any API role, when it tries to add an admin, or change or delete a row of `admin_changes`, then the database refuses
- [ ] Given a write with no reason, when it is sent, then it is refused
- [ ] Given a write, when it is saved, then one change row has who, before, after and reason, and all admins get an email
- [ ] Given two admins, when the second saves what they saw before the first saved, then the answer is 409 `changed_since`
- [ ] Given any admin answer, when it is read, then of people it holds only the owner's name and email, and no tech, customer, job, address or money
- [ ] Given a write with a reason, when it is saved or fails, then the reason is in no log line
- [ ] Given a plan with a feature of kind `stops` turned on, when it is saved with no limit, then the answer is 409 `limit_needed`
- [x] Given a feature is paused, when the next request asks, then it is `paused`; turned back on, the next is `taken`
- [ ] Given emails are paused, when a login code is asked, then it is sent
- [ ] Given a phone 320 px wide, when Switches opens, then every switch can be used
- [ ] Given the web's first load, when it is measured, then the admin pages are not in it

## Permissions

- [ ] Given a member without `business.manage`, when they read the plan, then the answer is 403
- [ ] Given an owner of business B, when they read the plan of business A, then the answer is 404

## Out of scope

- See `shape.md`
