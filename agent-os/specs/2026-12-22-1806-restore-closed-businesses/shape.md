# Shape: Restore closes a closed business again (B386), counts apart (B398)

## Why

A sole owner's Delete my account (B323) closes the business. A restore from before it brings the
business back open: B357 erases the owner again, not the close. Edan on #642 (2026-12-22): the
restore closes it again. B398: `erased.sh` writes one count, so a replay that erased only a
customer also excuses lost logins or settings in the restore check. No API route, no screen.

## The list

`identity.closed_businesses (business_id, closed_at)`, key `business_id`. Same rules as the other
three lists: ids and a time, append-only for every role, RLS on, no policy, no grant, no audit
trigger, no foreign key (a copy may be older than the row). Backfill: every deleted business with
a `business.close` audit row, with its `deleted_at`.

## Doors (one migration, `20261222220000_restore_closed_businesses.sql`)

- **`identity.close_business(business, actor, at)`**: the close steps moved out of
  `delete_my_account` (soft delete, `business.close` audit row, members' locks, sessions of members
  with no other live business), plus the list row. The delete and the replay both run it
- **`identity.re_close_business(business, at)`** returns boolean: closes a listed business still
  open in the copy, at its listed time. Not in the copy or already closed: false, nothing written.
  The audit row has no actor (the list holds no person)
- **`platform.re_erase_counts()`** (customers, members, accounts, businesses) does the replay;
  `platform.re_erase()` stays as their sum
- All granted to no one

## Decisions (small, reversible)

- **The list decides, not the owners in the copy.** Only a real close adds a row, so a listed
  business closes again even when the copy still shows another live owner (they left or were
  turned off between the backup and the delete). A business that is not listed never closes, even
  when the replay erases its only owner in the copy
- **Closes and member erases run in time order together**, a close first at the same time, like
  the live delete. "Last business" decides if a member erase also takes the login: a close too
  early would erase someone the live erase kept, too late would keep someone it erased
- **One "last business" rule, `identity.is_last_business(business, person, as_of)`**, for the live
  erase (today's state) and the replay (the time of the erase). A business closed or left after the
  erase still knew the person then, so their name and login stay. A membership started after the
  erase also keeps them: the copy is then from after the erase, and the name and login are new.
  Invites made after the erase stay open
- Members keep their membership rows, and jobs, offers and money of other people stay as they
  were: the live close does not touch them

## Scripts

- `erased.sh` exports and applies `closed_businesses.csv` too. `re_erase_count` holds the counts
  apart: `customers=1 members=1 accounts=1 businesses=1`
- `restore-check.mjs`: a listed business still open fails the erased check, the ok line counts
  businesses, the list may grow. Tables may hold fewer rows only when a member or account
  was replayed: a customer erase or a close deletes no counted row
- `erased.sh apply` fails when only some of the four list files are in the dir: a missing list would
  leave people or businesses back without a word. None is normal (the monthly restore test)

## Not changed

What the live delete does and answers. The undo of a close (#623): when built, it must also take
the business off the replay.
