# Acceptance: marks no one can forge (B843)

Each line becomes one test with the same words, in `supabase/tests/open_marks.sql` if no other file is named. "The
owner" is the role that owns the functions: what a write inside any definer function runs as. Lines marked (guard) hold today.

## A setting opens nothing

- [x] Given `jobs.correcting` set as a setting, when the owner changes a done job's amount, then the database refuses (55000)
- [x] Given `jobs.erasing` set as a setting, when the owner clears a canceled job's reason, then the database refuses (55000)
- [x] Given `jobs.erasing` set as a setting, when the owner clears a sent estimate's note or sets its line to `erased`, then the database refuses both (23514)
- [x] Given `jobs.taking_back` set as a setting to an accepted job, when the owner moves it to new, then the database refuses (23514)
- [x] Given `jobs.closing_early` set as a setting to an accepted job, when the owner moves it to done, then the database refuses (23514)
- [x] Given `jobs.erasing` set as a setting, when a copy changes to exactly what an erase leaves, then it is refused (JV409) (`passed_jobs.sql`)
- [x] Given service_role, when it sets jobs.taking_back itself and moves a job back to new, then the database refuses (23514) (`hand_back.sql`)
- [x] Given `service_role` with the setting of a correction, an erase or an early close, when it makes that change, then the database refuses as before (guard: `ledger_balance.sql`, `customer_erase_cancel_reason.sql`, `owner_close_early.sql`, unchanged)
- [x] Given every function in the app schemas, then none reads or sets one of the four settings, and only `documents.erasing` compares `current_user` with a function's owner (B854 made it five settings and no function: `b854.md`)

## A mark opens one thing

- [x] Given the mark of a correction open for one job, when the owner changes the amounts of that job and of another done job, then the first is saved and the other is refused (55000)
- [x] Given the mark of a take back open for one job, when the owner moves another accepted job to new, then the database refuses (23514)
- [x] Given the mark of an early close open for one job, when the owner moves another accepted job to done, then the database refuses (23514)
- [x] Given the mark of a correction, when the owner clears a canceled job's reason, or given the mark of an erase, when they change a done job's amount, then the database refuses (55000)
- [x] Given the mark of a take back, when the owner moves that job to done, or given the mark of an early close, when they move it to new, then the database refuses (23514)
- [x] Given a mark of a correction opened for no job, when the owner changes a done job's amount, then the database refuses (55000)
- [x] Given the mark of an erase, when a copy changes, then only to what an erase leaves: no address, notes, answers or reason, and nothing else (`passed_jobs.sql`)
- [x] Given a mark of another transaction, when the owner makes the change it names, then the database refuses
- [x] Given a mark that is open, when the same mark is opened again, then the database refuses (23505)

## The doors work as before and leave nothing open

- [x] Given a correction, a take back, an early close and a customer erase in one transaction, when they are done, then all four are saved and `platform.open_marks` is empty
- [x] Given two corrections and two take backs in one transaction, then all are saved
- [x] Given a tech with two accepted jobs, when the tech is turned off, then both go back to new and no mark is left
- [x] Given a correction the database refuses inside its update, when the error is caught in a savepoint, then no mark is left and the next change of that job's amount is refused (55000)
- [x] Given `jovi_api` with all four settings set, when it closes, corrects, takes back and erases, then every answer is the same as without them
- [x] Given every pgTAP file and API test on close, correct, hand back, take back, pull back, erase and job links, then its assertions pass unchanged, but the lines of `hand_back.sql` and `passed_jobs.sql` named above (guard: full `scripts/db-test.sh` and API db tests)

## Permissions

- [x] Given `public`, `anon`, `authenticated`, `service_role` and `jovi_api`, then none has any right on `platform.open_marks`, which has RLS on and no policy, and none may run `platform.open_mark`, `close_mark` or `mark_is_open`
- [x] Given `jovi_api` or `service_role`, when it inserts a mark or calls `platform.open_mark`, then it is refused (42501)
- [x] Given the functions this replaces, then no app role may run them, bar the door `jobs.correct_amount` for `jovi_api` (guard)
- [x] Given every table in the app schemas, when it is checked, then it has a business_id or is a named exception (`business_isolation.sql`)

## Out of scope

- Any change for a route, the app or the web; invoices (`documents.erasing`); `jobs.event_point`; see "Left out" in `shape.md`
