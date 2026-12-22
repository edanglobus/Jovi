# Shape: Restore replay reads "login wiped" (B412)

## Why

An owner erase (B232) takes the person's name, phone and login only in their last business. The
list says who was erased where and when, not if the login went. So the replay works it out from the
copy (`identity.is_last_business`), and a copy from before the erase can differ from what was true:

- **Login kept, wrong**: Dani left Lock Co, then Bright Home erased her (last business, login gone).
  A copy from before she left shows her live in Lock Co: she keeps her name, phone and login. The
  check says nothing. This is the gap from the review of #674
- **Login wiped, wrong**: Erin joined Lock Co, then Bright Home erased her (login kept). A copy from
  before she joined knows only Bright Home: the replay wipes a person who still has a business

No API route, no app screen, no change in what a live erase does or answers.

## Where the list is read

Both ways. `identity.erased_members` is in every dump, as old as the dump. At a restore,
`erased.sh export` reads it live from the database being replaced (or from the newest backup), and
`apply` adds the newer rows to the copy. A row the copy already had is from before the backup, so
the copy itself is already from after that erase. The rows that matter come from the export.

## What is saved

`identity.erased_members.login_wiped boolean`, null allowed. `identity.erase_member_data` saves the
decision it took, in the same transaction and under the same locks. Null means "erased before
B412". Still ids, a time and a yes or no: no personal value. Append-only stays as it is, with no
exception, so old rows are never filled in.

## Older rows: worked out at export, never guessed

Export writes the saved value. For a null it reads the source's user row, as an erase that wipes
the login sets `identity.users.deleted_at` to its own time:

| User row in the source                                                | `login_wiped` |
| --------------------------------------------------------------------- | ------------- |
| not deleted, or deleted after this erase                              | false         |
| deleted at exactly this erase's time                                  | true          |
| deleted before this erase, and no name, phone, username or login left | true          |
| anything else (deleted before, something left; no user row)           | empty         |

The export reads the column in a way that also works on a source without it (`to_jsonb`), so a
source from before B412 needs no migration to be exported.

`apply` stops, before it changes anything, when a row the copy does not have yet has no answer: an
empty value, or a folder from before B412 (three columns). It names the business and user ids. The
person fills in `t` or `f` in the CSV (runbook) and runs it again.

## Replay (one migration, `20261223040000_restore_login_wiped.sql`)

One rule, `identity.wipes_login(business, person, at, as_of)`, granted to no one, used by
`erase_member_data` and `re_erase_member`. It reads the saved value of that list row:

- **false**: never wipe, whatever the copy shows
- **true**: wipe, also when the copy still shows an older membership elsewhere. One guard: a live
  membership in an open business that started after the erase keeps the login (new data)
- **null, or no row** (the live erase, or an old row the copy already had):
  `is_last_business`, as today

A live erase has no list row yet at its time, so it takes the last line, then saves the answer.

**A true row whose business is not in the copy** (started after the backup) now still wipes the
login. Today such a row is skipped, and it was the earlier erase that wiped the login by mistake;
with that one saved as false, nobody would. False and null rows there still change nothing.

**A copy with only the auth login** (no `identity.users` row): the person's phone is still in
`auth.users`. The replay used to skip such a person, so the check failed and applying again could
not fix it. Now a true row and a deleted account (B357) clear it. Without a user row there can be no
membership, so no live one is touched. False and null rows change nothing there.

## Check

`restore-check.mjs` **erased** also fails for a member row with `login_wiped` true where the copy
still has a name, phone, username, login or auth phone, unless the guard above keeps it. Ids and
counts only. The backup job runs this check on dumps from before the migration too (the release
backup runs first), so the query must work without the column (`to_jsonb` again).

## Deploy

- **Older API version**: `erase_member` and `delete_my_account` keep their names, inputs and
  answers, and the decision is made in the database. An old API saves the value too
- **An erase running during the migration** may finish in the old function: its row is null, and
  the export works it out like any older row. No step after the deploy
- Changing `scripts/restore` changes the backup image: `node scripts/backup/image.mjs --write`

## Decisions (small, reversible)

- No backfill in the table: it would need a hole in the append-only trigger, and the export can
  answer at any time from data that stays (`deleted_at`)
- `apply` stops on "not known" instead of using the old rule: the old rule is the wrong wipe
- The guard covers only memberships from after the erase. An older one in the copy is one the
  person had already left when the login went: the live erase checked
- A true row whose business the person joined again and left (found in the build) wipes the login
  too. The replay used to skip every rejoin, and the check would then fail on it

## Not changed

When a deleted account is wiped (always, by its own list), customers, closed businesses, order of the replay.
