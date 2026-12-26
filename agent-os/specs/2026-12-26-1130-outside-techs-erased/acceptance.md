# Acceptance: outside techs of a closed business are erased (B714)

Each line is one test, same words. pgTAP: `closed_outside_techs.sql` for the timer, `people_without_a_login.sql` for the key. The
restore lines are in `outside_techs_re_erase.sql`. Otis is an outside tech of Key Pro, which closed. Nell is one of Best Locks, which is open.

## The timer

- [ ] Given Key Pro closed today, when the timer runs, then Otis keeps his name and phone and nothing is written
- [ ] Given Key Pro closed 29 days ago, when the timer runs, then nothing changes; given exactly 30 days, then his name and phone are gone
- [ ] Given Otis was erased by the timer, when the rows are read, then his `deleted_at` is set in `outside_techs` and `users`, and he is in `erased_members` once with `login_wiped` true
- [ ] Given Otis had a waiting link and an accepted job not started, when the timer erases him, then the link and the offer are closed and the job has no tech
- [ ] Given Otis has closed jobs, ledger lines and a settle-up, when the timer erases him, then all of them are the same as before and his name reads as null
- [ ] Given the timer erased Otis, when `audit.log` is read, then it has one `team.erase` row with his id and no actor, no row holds his name or phone, and no older row changed
- [ ] Given the timer ran, when it runs again, then it answers 0 and writes nothing
- [ ] Given Otis was removed by hand before the close, when the timer runs, then nothing is written for him
- [ ] Given Key Pro closed, was opened again and closed again 5 days ago, when the timer runs, then Otis keeps his name and phone
- [ ] Given Key Pro was opened again before the 30 days, when the timer runs after them, then Otis keeps his name and phone
- [ ] Given three people to erase, when the timer runs with room for two, then it answers 2, and the next run answers 1
- [ ] Given the migrations ran, when `cron.job` is read, then `erase-closed-outside-techs` is there once and runs each night

## Two businesses

- [ ] Given Key Pro and Best Locks saved the same phone, when the timer erases it in Key Pro, then Best Locks still has the name, the phone, its jobs and its working link
- [ ] Given Otis also has his own account and is a member of Best Locks, when the timer erases him in Key Pro, then his account, login, name and membership stay
- [ ] Given Key Pro has members, when the timer runs, then no member's name, phone, login or membership changes

## Restore

- [ ] Given a copy from before the close, when the replay runs, then Key Pro is closed and Otis has no name and no phone
- [ ] Given a copy from after the close and before the erase, when the replay runs, then Otis has no name and no phone, and a second replay answers 0

## The key

- [ ] Given a person with no login, when a membership is saved for them by the database owner or `service_role`, then 23503 by `memberships_login_fkey`
- [ ] Given a member, when their membership is changed to a person with no login, then 23503
- [ ] Given a person with a login, when they make a business or join by invite, then it works as before
- [ ] Given the keys, when `pg_constraint` is read, then `memberships_login_fkey` is validated and `memberships_user_id_fkey` is still there

## Permissions

- [ ] Given `anon`, `authenticated`, `service_role` or `jovi_api`, when they call the timer's function, then 42501
- [ ] Given the owner of Best Locks, when Key Pro is closed and not erased yet, then no list or name lookup gives them Otis
- [ ] Given a member of closed Key Pro, when they list its outside techs, then 42501, before and after the 30 days

## Out of scope

- Erasing anything else of a closed business: members' names, customers, open invites, notes (B387 decides; today it is kept)
- The undo itself, and telling an outside tech that the business closed
- Words in the Privacy Policy about outside techs (Edan's text, for a row before B657)
- A business that is open but not used any more
