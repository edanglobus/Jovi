# Acceptance: Restore closes a closed business again (B386, B398)

Sources: backlog B386, B398, Edan on #642, B357 `../2026-12-22-1601-restore-reerase-people/`.
DB lines are pgTAP in `supabase/tests/restore_closed_businesses.sql`; script lines in
`scripts/restore-check.test.mjs` and `scripts/restore/restore.db.test.mjs`.

## The list of closed businesses

- [x] Given a sole owner deletes their account, when `identity.closed_businesses` is read, then it has one row with the business id and its close time, and nothing else
- [x] Given an owner with a co-owner deletes their account, when the list is read, then it has no row for that business and the business stays open
- [x] Given a business closed before this change, when the migration runs, then the list has a row for it with its deleted_at
- [x] Given the closed list, when the database owner updates, deletes or truncates it, then the database refuses (append-only)

## Close again

- [x] Given a copy from before the close, when re-erase runs, then the business is closed at its listed time with a business.close audit row
- [x] Given that copy, when re-erase runs, then a member with no other business loses their sessions, a member with another business keeps them, and memberships, jobs and ledger lines of other people are unchanged
- [x] Given that copy still shows another live owner there, when re-erase runs, then the listed business closes anyway (the original really closed it)
- [x] Given a business that is not listed, when the replay erases its only owner in the copy, then it stays open
- [x] Given a listed business that is not in the copy, when re-erase runs, then nothing fails and nothing changes
- [x] Given a replayed copy, when re-erase runs again, then it answers 0 and writes no audit row
- [x] Given a person erased in one business while their other business was open, when that one closed later and re-erase runs twice, then their name and login stay
- [x] Given a person erased in one business after their other business closed, when re-erase runs, then their name and login are gone
- [x] Given a person erased in one business, whose other business closed later and who then got a new invite there, when re-erase runs, then their name, login and the new invite stay
- [x] Given a person erased in one business who later left their other business, when re-erase runs, then their name, login and a newer invite stay, and what the erase missed there is cleared
- [x] Given a person erased in their last business who joined another business later, when re-erase runs, then their new name and login stay

## Counts (B398)

- [x] Given a copy with a customer, a member, an account and a business to replay, when `platform.re_erase_counts()` runs, then it answers each count apart and `platform.re_erase()` answers their sum
- [x] Given `erased.sh apply` with a dir, when it ends, then re_erase_count there holds the four counts apart
- [x] Given a replay that erased only customers or closed only businesses, when the row count check runs, then a table with fewer rows than the manifest fails
- [x] Given a replay that erased a member or an account, when the row count check runs, then the tables a replay deletes from may hold fewer rows
- [x] Given a re_erase_count file that is missing or not in the four counts form, when the check reads it, then no table may hold fewer rows

## Restore (scripts)

- [x] Given a dump taken before a sole owner's delete and the newest lists exported after it, when the dump is restored, then the business is closed and the check passes
- [x] Given `erased.sh export <dir>`, when it reads the source, then it also writes closed_businesses.csv with only ids and times
- [x] Given a dir with only some of the four list files, when `erased.sh apply` runs, then it fails before any psql call and names the missing files; with none it goes on
- [x] Given a copy where a listed business is still open, when the check runs, then the erased check fails and names only its id
- [x] Given a clean copy, when the check runs, then the ok erased line also counts businesses, and `identity.closed_businesses` may hold more rows than the manifest
- [x] Given the runbook in `infra/README.md`, when it is read, then it names closed_businesses.csv, says to migrate the copy first, how to keep a reopened business open, and to run the backfill once after the deploy

## Permissions

- [x] Given the API role, an owner or a tech, when they read or write `identity.closed_businesses`, then they are refused
- [x] Given anon, authenticated, service_role or the API role, when they call `identity.close_business`, `identity.re_close_business` or `platform.re_erase_counts`, then they are refused (granted to no one)
- [x] Given a listed close of business A, when re-erase runs, then business B is unchanged

## Out of scope

- Undo of a close within 30 days (#623); any API route or app screen
