# Acceptance: The settle-up day reminder (B809)

Each line becomes one test with the same words. Tests are written before code.

## Planning (pgTAP)

- [x] Given a live business on its settle-up day at 15:00 local, when the planner runs twice, then it has one waiting item with today's date, due at 17:00 local, with no requester
- [x] Given a business at 13:00 or at 18:00 on its settle-up day, when the planner runs, then it gets no item
- [x] Given a business at 15:00 on another weekday, when the planner runs, then it gets no item
- [x] Given a deleted business, when the planner runs, then it gets no item
- [x] Given the migrations ran, when cron.job is read, then one 'plan-settle-up-reminders' job runs the planner at minute 52 of each hour

## Send (pgTAP)

- [x] Given a tech who owes and one who is owed, when the reminder runs, then the owner gets one center row with no job, the techs get none, and the answer has both balances and one notification with push true
- [x] Given the reminder already ran, when it runs again the same day, then nobody gets a second row
- [x] Given every balance is zero or settled, when the reminder runs, then nobody gets a row
- [x] Given an owner who turned settle_up_day off, when the reminder runs, then that owner gets no row and a co-owner does
- [x] Given an owner in quiet hours, when the reminder runs, then the center row is saved and its notification has push false
- [x] Given only the owner's own balance is open, when the reminder runs, then that owner gets no row
- [x] Given the item's day is not today, when it runs, then it answers skipped not_today and writes nothing
- [x] Given the owner picked another weekday since, when it runs, then it answers skipped day_changed and writes nothing
- [x] Given a deleted business, when the reminder runs, then nobody gets a row

## Words (API, unit)

- [x] Given Dani owes $310 and Mike is owed $120.50, when the words are made, then they read "Settle-up day at Lock Pros" and "Dani owes you $310 · You owe Mike $120.50"
- [x] Given five techs, when the words are made, then the three biggest show, then "2 more"
- [x] Given a tech whose name was erased, when the words are made, then they say "Removed person"
- [x] Given the reader has an own balance, when the words are made, then it is left out

## Handler (API)

- [x] Given an ok answer with one row to push and one held, when the worker runs the item, then one push goes with that person's words and the item is done
- [x] Given a skipped answer, when the worker runs the item, then nothing is pushed and the item is done
- [x] Given the database fails, when the worker runs the item, then the queue tries again
- [x] Given any send, skip or failed push, when the logs and reports are read, then they never hold an amount, a name or a person's id
- [x] Given a real business with an open balance, when its item is due, then the owner's phone gets one reminder with the amount (DB test)

## Category and apps

- [x] Given the categories, when they are read, then `settle_up_day` is an owner category with its own switch, on the push channel `updates`
- [x] Given an owner, when Notification settings show, then "Settle-up day reminder" has a switch that can be turned off; a tech doesn't see it
- [x] Given an owner, when a `settle_up_day` push or row is tapped on the phone, then Money opens and the notice is marked read
- [x] Given someone who may no longer see balances there, when it is tapped, then a push opens the notification center and a row only marks it read
- [x] Given a `settle_up_day` row on the web, when it shows, then it is a link to Money; for a business Money doesn't show, it is no link

## Permissions

- [x] Given someone with `settlement.manage` but not `balance.view_all`, or a disabled owner, when the reminder runs, then they get no row
- [x] Given business B's owner, when business A's reminder runs, then they get nothing and no balance of B is in the answer
- [x] Given the app roles, when they call the planner, the door or the reminder, then only `jovi_api` may run the reminder, and no member can enqueue its item
- [x] Given a signed-in caller, when the reminder is asked for as them, then it is refused

## Out of scope

- A time the owner picks; a second reminder; a notice to the tech
- Amounts in the center row
- A notification settings page on the web
