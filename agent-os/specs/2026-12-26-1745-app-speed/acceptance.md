# Acceptance: app speed

Each line becomes one test with the same words. Tests are written before code.

## Fewer trips to the database

- [x] Given a SQL text that ran before, when it runs again, then its params go with their types
- [x] Given a query with known types that fails, when it runs again, then the database is asked for the types again
- [x] Given a query with no params, when it runs twice, then it is sent as it is
- [x] Given as many texts as it may hold, when a new one runs, then the new one is not kept
- [x] Given a query that ran before, when a caller runs it, then the whole call takes 3 trips: begin, the query with its setup, commit
- [x] Given a call, when its first query runs, then it already runs as jovi_api, as that person and with the time limits
- [x] Given a call as one person, when the next call on the same connection is a timer's, then nothing of the person is left
- [x] Given a setup the database refuses, when the call runs, then the work's query never ran and the setup's own error comes back

## Dates and money in lists

- [x] Given a list of 100 jobs in one zone, when each row says its day, time and clock, then each format is made at most once
- [x] Given a list of 100 prices, when each is said, then the money format is made at most once
- [x] Given the same moment in two zones, when it is said in one and then the other, then each says its own time
- [x] Given whole dollars, when they are said without cents and then with, then each keeps its own form
- [x] Given a time zone nobody knows, when it is asked twice, then it throws both times

## The saved session

- [x] Given a saved session, when ten calls ask for it one after another, then the keychain is read for the first only
- [x] Given a refreshed session, when it is saved, then the next call gets the new one and the keychain has it
- [x] Given a sign out, when the session is asked for, then there is none
- [x] Given a read on its way, when the person signs out before it ends, then that session is not held
- [x] Given a sign out on its way, when a call reads the session before it ends, then that session is not held
- [x] Given a save the keychain refuses, when the session is asked for, then it is what the keychain has
- [x] Given nothing saved, when it is asked twice, then the keychain is asked both times

## Jobs list

- [x] Given the Jobs list, when it opens, then it waits for the business's time zone and not for the month's numbers (the tests of `jobs-kept-rows` and `jobs-mark-paid` have no month numbers)

## On my way and Arrived

- [x] Given the phone read its place in the last 15 s within 100 m, when the point is asked, then that one is used and no new reading is waited for
- [x] Given the phone has no such reading, or fails to give it, when the point is asked, then a new reading is taken

## A press can be seen

- [x] Given a finger on a choice, or on − or +, then that one looks pressed until the finger lifts
- [x] Given a finger on a day of the calendar or the list, then that day looks pressed until the finger lifts

## Permissions

- [x] No new route or permission. Given a call, then its first query runs as `jovi_api` as that person (above), and every row security test passes unchanged

## Out of scope

- See "Left for later" in `shape.md`
