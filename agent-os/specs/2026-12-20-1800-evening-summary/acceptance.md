# Acceptance: evening summary push (B294)

Each line becomes one test with the same words. Tests are written before code.
Sources: Edan on #449 (19:00 business time, owner only, push only, jobs done today, money in by
method, open and stuck jobs); product spec F17 (owner category "evening summary"), F7 (days in
the business time zone, "Open now"), 8 (scheduled sends on the job queue); v0-acceptance ("on
the way for more than 60 minutes is marked stuck"); B201 spec. pgTAP lines go in
`supabase/tests/evening_summary.sql`.

## Planning (pgTAP)

- [ ] Given a live business in America/New_York at 15:00 local, when messaging.plan_evening_summaries runs, then one waiting 'messaging.evening_summary' queue row of that business is written with payload {day: today local}, run_at today 19:00 New York time and no requester
- [ ] Given a live business at 20:00 local, when messaging.plan_evening_summaries runs, then its one new item is for tomorrow at 19:00 local
- [ ] Given the planner already ran, when it runs again, then no second item is written for the same business and day
- [ ] Given today's item already ran (done), when the planner runs before 19:00 the same day, then no new item for that day is written
- [ ] Given a waiting item never claimed, when the business time zone changes to America/Los_Angeles and the planner runs, then the same item moves to 19:00 Los Angeles time
- [ ] Given a waiting item already claimed once (tries 1) or already due, when the planner runs, then its run_at is not changed
- [ ] Given the night the clocks change, when the planner plans that day, then run_at is 19:00 local time of that day
- [ ] Given a deleted business, when the planner runs, then it gets no item
- [ ] Given the migrations ran, when cron.job is read, then one 'plan-evening-summaries' job runs messaging.plan_evening_summaries() at minute 47 of each hour

## Day facts (pgTAP)

- [ ] Given today 2 done jobs (cash $120, card $80.50), 1 done job closed yesterday and 1 canceled today, when jobs.day_summary runs at 19:00, then jobs_done is 2 and money_in is [{cash, 12000}, {card, 8050}]
- [ ] Given done jobs paid by check and by cash, when jobs.day_summary runs, then money_in lists cash before check, and a method with no job is not listed
- [ ] Given a job closed done at 23:30 local yesterday (after midnight UTC today), when jobs.day_summary runs today, then it is not counted
- [ ] Given open jobs new, taken, on the way and one scheduled for tomorrow, when jobs.day_summary runs, then open is 3 (the job scheduled later is not counted)
- [ ] Given a job on the way for 61 minutes and one for 59 minutes, when jobs.day_summary runs, then stuck is 1 and both count as open
- [ ] Given a deleted job, when jobs.day_summary runs, then it is in no count
- [ ] Given no jobs today, when jobs.day_summary runs, then jobs_done 0, money_in [], open 0 and stuck 0

## Send (pgTAP)

- [ ] Given an owner (analytics.view_all) and a tech, when messaging.evening_summary runs for today, then the owner gets one evening_summary center row with no job, the tech gets none, and the answer has outcome ok, the business name, the day facts and one notification with push true
- [ ] Given messaging.evening_summary already ran for the business and day, when it runs again, then it answers skipped already_sent and writes nothing
- [ ] Given an owner who turned evening_summary off, when messaging.evening_summary runs, then that owner gets no row and the day is still marked sent
- [ ] Given an owner in quiet hours at 19:00, when messaging.evening_summary runs, then the center row is saved and its notification has push false
- [ ] Given the local day already ended, when messaging.evening_summary runs for it, then it answers skipped too_late and writes nothing
- [ ] Given a local day not yet begun, when messaging.evening_summary runs for it, then it answers skipped not_due, writes nothing and does not mark that day sent
- [ ] Given a deleted business, when messaging.evening_summary runs, then it answers skipped not_found
- [ ] Given a disabled owner, when messaging.evening_summary runs, then that owner gets no row

## Push words (API, unit)

- [ ] Given "Lock Pros" with 5 done, cash $800 and card $440, 3 open and 1 stuck, when eveningSummaryText runs, then the title is "Lock Pros today" and the body is "5 jobs done · $1,240 in: cash $800, card $440 · 3 open · 1 stuck"
- [ ] Given 1 done job of $95.50 by Zelle, 0 open and 0 stuck, when eveningSummaryText runs, then the body is "1 job done · $95.50 in: zelle $95.50 · 0 open"
- [ ] Given nothing done, when eveningSummaryText runs, then the body starts with "No jobs done" and has no money part

## Handler (API, with fakes)

- [ ] Given a 'messaging.evening_summary' item and an ok answer with one row to push and one held, when the worker runs it, then one push goes with category evening_summary, no job and the summary words, and the item is done
- [ ] Given a skipped answer (already_sent, too_late, not_due, not_found), when the worker runs the item, then nothing is pushed and the item is done
- [ ] Given the database fails, when the worker runs the item, then the handler throws so the queue retries
- [ ] Given the push fails, when the worker runs the item, then the handler does not throw and the error is logged and reported without the words
- [ ] Given any send or skip, when the log lines are read, then they have businessId, day, outcome and count, and never an amount, the business name or a person's id
- [ ] Given a payload with no valid day, when the worker runs the item, then it is refused by the kind's schema
- [ ] Given a real business with a done job, when the planner's item is due and the queue worker runs, then the push fake gets one evening summary for the owner (DB test)

## Wiring

- [ ] Given the app is built, when the queue worker's handlers are listed, then 'messaging.evening_summary' has one handler

## Permissions

- [ ] Given a business A item, when messaging.evening_summary runs, then only owners of business A get a row and the facts count only business A's jobs
- [ ] Given an owner of business B only, when business A's summary runs, then they get nothing
- [ ] Given roles authenticated, anon and jovi_api, when they call platform.enqueue with kind 'messaging.evening_summary', then it is refused with 42501 (no queue_kinds row)
- [ ] Given roles authenticated, anon, service_role and jovi_api, when they call messaging.plan_evening_summaries or jobs.day_summary, then they are refused
- [ ] Given roles authenticated, anon and service_role, when they call messaging.evening_summary, then they are refused; only jovi_api may call it
- [ ] Given roles authenticated, anon, service_role and jovi_api, when they read messaging.evening_summaries, then they are refused

## Out of scope

- Any phone or web screen: tapping the push, numbers in the center row, a settings change (the
  `evening_summary` switch already exists)
- Email or SMS copy of the summary (Edan: push only)
- A time other than 19:00, or a time the owner picks (product question if wanted later)
- Partner (V1) and dispatcher (V2) roles: whoever holds `analytics.view_all` gets it; the
  dispatcher's "operations only" view is not modeled in V0
- Push words in other languages (English like the offer push, B208)
