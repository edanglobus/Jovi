# Acceptance: Restore replay reads "login wiped" (B412)

Sources: backlog B412 (review of #674), Edan on #189 (erased data is erased again after any
restore), B232 (the login goes only in the last business), B357
`../2026-12-22-1601-restore-reerase-people/`, B386 `../2026-12-22-1806-restore-closed-businesses/`.
DB lines are pgTAP in `supabase/tests/restore_login_wiped.sql`; script lines in
`scripts/restore-check.test.mjs` and `scripts/restore/restore.db.test.mjs`. "Login" below means
name, phone, username, email login and auth phone.

## Saved at the live erase

- [x] Given Dani is only in Bright Home, when the owner erases her there, then her row in `identity.erased_members` has login_wiped true
- [x] Given Erin is also live in Lock Co, when Bright Home erases her, then her row has login_wiped false and her login stays
- [x] Given a person deletes their account, when the list is read, then each of their rows has login_wiped true or false, never null
- [x] Given a row with login_wiped null, true or false, when the database owner updates, deletes or truncates, then the database refuses (append-only, no exception)
- [x] Given `identity.erased_members`, when its columns are read, then it has business_id, user_id, erased_at and login_wiped, and nothing else

## Replay

- [x] Given a row with login_wiped true and a copy from before the person left Lock Co, when re-erase runs, then their login is gone and their user row is deleted at the listed time
- [x] Given a row with login_wiped false and a copy from before the person joined Lock Co, when re-erase runs, then their login stays and their data in Bright Home is gone
- [x] Given a person erased in Bright Home (false) and later in Lock Co (true), and a copy from before they joined Lock Co, when re-erase runs, then their login is gone
- [x] Given a row with login_wiped true whose business is not in the copy, when re-erase runs, then the person's login is gone and nothing else changes
- [x] Given a row with login_wiped false or null whose business is not in the copy, when re-erase runs, then nothing fails and nothing changes
- [x] Given a row with login_wiped true and a live membership in an open business that started after the erase, when re-erase runs, then the login stays
- [x] Given a row with login_wiped true and a person who joined that business again and left, when re-erase runs, then their login is gone
- [x] Given a row with login_wiped true and a copy that has only the person's auth login (no user row), when re-erase runs, then their auth phone and phone identity are gone, and with false or null they stay
- [x] Given a listed account and a copy that has only its auth login (no user row), when re-erase runs, then its auth phone and phone identity are gone
- [x] Given a row with login_wiped null, when re-erase runs, then the login goes only when the copy shows no other business at the time of the erase (as before)
- [x] Given a replayed copy, when re-erase runs again, then it answers 0, writes no audit row and leaves every login_wiped value as it was
- [x] Given a replay that wiped only a login, when the counts are read, then it counts as one member

## Export

- [x] Given `erased.sh export <dir>`, when it reads the source, then erased_members.csv has business_id, user_id, erased_at and login_wiped, and holds only ids, times and t or f
- [x] Given an older row (null) of a person who is not deleted, or was deleted after that erase, when it is exported, then login_wiped is f
- [x] Given an older row of a person deleted at exactly that erase's time, when it is exported, then login_wiped is t
- [x] Given an older row of a person deleted before that erase, when it is exported, then login_wiped is t with nothing personal left and empty with something left
- [x] Given a row with a saved value, when it is exported, then the file has the saved value, whatever the user row says
- [x] Given a source from before this change (no login_wiped column), when it is exported, then it works and each value follows the rules for older rows

## Apply

- [x] Given a dump from before a person left Lock Co, and lists exported after Bright Home erased them, when the dump is restored and the lists applied, then the login is gone and the check passes
- [x] Given a dump from before a person joined Lock Co, and lists exported after Bright Home erased them, when the dump is restored and the lists applied, then the login stays and the check passes
- [x] Given a lists folder with an empty login_wiped on a row the copy does not have, when `erased.sh apply` runs, then it fails, names the business and user ids, and the copy is unchanged
- [x] Given a lists folder from before this change (three columns) with a row the copy does not have, when `erased.sh apply` runs, then it fails the same way
- [x] Given rows without an answer that the copy already has, when `erased.sh apply` runs, then it goes on
- [x] Given that folder with t or f filled in by hand, when `erased.sh apply` runs again, then it goes on and uses it
- [x] Given a listed member erase (login_wiped true) and a listed account whose people have only an auth login in the copy, when `erased.sh apply` runs, then the check passes

## Check

- [x] Given a row with login_wiped true and a copy where the person still has a name, phone, username, email login or auth phone, when the check runs, then the erased check fails and names only ids and counts
- [x] Given a row with login_wiped true and a live membership in an open business from after the erase, when the check runs, then that person does not fail it
- [x] Given a row with login_wiped false or null and a person with a login, when the check runs, then the erased check is ok
- [x] Given a copy without the login_wiped column, when the check runs, then it does not fail for it (the release backup runs before the migration)
- [x] Given the runbook in `infra/README.md`, when it is read, then it says what login_wiped means and how to fill in a row without an answer

## Permissions

- [x] Given the API role, an owner or a tech, when they read or write `identity.erased_members`, then they are refused
- [x] Given anon, authenticated, service_role or the API role, when they call `identity.wipes_login` or `identity.erase_login`, then they are refused (granted to no one)
- [x] Given a row of business A with login_wiped true, when re-erase runs, then the person's membership, points and notes in business B are unchanged

## Out of scope

- **A stale membership**: the wiped person can still be listed as a member of a business they left
  after the backup, without a name or a login. A leave is not listed, for anyone. The owner can
  erase them there
- A person given back by hand after a wipe; any API route or app screen
