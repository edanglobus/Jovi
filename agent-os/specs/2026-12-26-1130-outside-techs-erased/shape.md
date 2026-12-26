# Shape: outside techs of a closed business are erased (B714)

Sources: backlog B714 (security review of #951), `../2026-12-25-2200-job-by-link/b652.md`, ADR 0024, B386
`../2026-12-22-1806-restore-closed-businesses/`, B323 `../2026-12-22-0130-delete-my-account/`, Edan on #623.

## Why

An outside tech has no account, so only the business can erase their name and phone (`remove_outside_tech`). When its sole owner
deletes their account the business closes, nobody can open it, and the name and phone stay for good. Also, only code keeps a person
with no login out of `identity.memberships`; the database should.

## When: 30 days after the close, not at the close

- Today nothing in a closed business is ever erased: the close is a soft delete, the data is kept, and a 30-day undo comes later
  (B387, #623). So there is no moment to join yet, and erasing at the close would break that undo
- 30 days is the restore window of `standards/database/audit-and-delete.md` ("Hard delete only by a scheduled job") and of
  product-spec 8, and the longest undo anyone wrote down. This is the first timed erase of a closed business; a later purge of
  the rest uses the same moment
- Until then nothing changes, and no one can read them: every reader checks a live membership in a live business
- **Default, easy to change**: one number in one function. No business can have an outside tech before the app can send a
  link (B657, B658), so the first real erase is at least 30 days after that. Until then Edan can pick another number, or none

## The timer

`identity.erase_closed_outside_techs(max_rows integer) returns integer` (how many). Granted to no one, not a definer: pg_cron runs it as the owner.
Cron job `erase-closed-outside-techs`, `11 4 * * *`, 500 erased a night, oldest close first; the rest go the next night.

1. Picks people with `outside_techs.deleted_at` null in a business with `businesses.deleted_at <= now() - interval '30 days'`.
   The time on the business counts, not `identity.closed_businesses`: that list keeps the first close, and an undo empties the first one
2. Locks the business row `for share` and the person's row `for update`, both `skip locked`, and so reads both again under the lock.
   An undo that commits first is seen; one that comes later waits. Lock order after that as today: person, job, offer, link
3. For each: `identity.erase_outside_tech_data(business, person, now())`, the one erase of today, not copied and not changed. Then one
   `team.erase` audit row, ids only, as `remove_outside_tech` writes, with no actor
4. An erase that fails is undone for that person only and doesn't count in the 500, so it never stops the others. It is tried again
   each night and leaves a warning in the database log: the two ids and the SQLSTATE, never the message (it can hold a name)

No check of open jobs or balance as in `remove_outside_tech`: the close refused both already, and nobody could settle them now.

What the erase does (B652, B653): name and phone go, `deleted_at` is set there and on the person, waiting offers and links end, jobs
taken but not started go back, and the person is listed in `identity.erased_members`.
**Stays**: jobs, ledger lines, settle-ups, audit rows and the last share. They name an id, shown as "Removed person".

## The same person in two businesses

A phone typed by two businesses is two people with two ids, never matched (ADR 0024, `outside_techs_user_id_key`). The erase goes by
business and id, so the other business keeps its own name and phone. If the person also has their own account, that is a third row: not touched.

## Restore

No change in the scripts. The timer lists the person as a removal by hand does, so `platform.re_erase()` clears an older copy: the close
comes first, then the erase, by time. The timer also runs in a restored copy that goes live, and there `deleted_at` is the listed close time.

## The key

`memberships_login_fkey`: `identity.memberships (user_id)` to `identity.users (login_id)`. `login_id` is the id of a person who logs
in and null for one who doesn't, so an insert or update with an outside tech is refused (23503). It is in the database, so it holds for
`service_role` and definers too. `on delete restrict`: nothing deletes a person.

- `memberships_user_id_fkey` stays: ADR 0024 keeps every key to `identity.users (id)`. `memberships_user` already indexes the column
- It can't fail on rows of today: every person of a membership has `has_login` true, and `has_login` never changes
- Not in other tables (invites, days off, push tokens): not asked, and their writers all start from a membership or a session

## Migrations

`lock_timeout` 5 s in the first two. A key is added and checked in two files (`standards/database/migrations.md`).

| File                                          | What                                                    |
| --------------------------------------------- | ------------------------------------------------------- |
| `20261227140000_membership_needs_login.sql`   | The key, `not valid`: already holds for new rows        |
| `20261227140100_membership_login_checked.sql` | `validate constraint`                                   |
| `20261227140200_closed_outside_techs.sql`     | The function, `revoke` from every role, `cron.schedule` |

No table, column or policy is added. `dispatch.job_links` and `dispatch.job_offers` keep their shape (B654, #972, works on them); the erase only
writes rows there through `dispatch.end_links_of`, as today. No API route, no screen.
**Way back**: `cron.unschedule('erase-closed-outside-techs')`, and drop the key. An erased name does not come back.

## For later rows

- **B387** (undo): only within the 30 days. It sets `businesses.deleted_at` to null, which stops the timer. That is not enough for a restore:
  `identity.closed_businesses` still lists the close, so `platform.re_erase()` closes the business again, with the first close
  time. That time can be over 30 days old, and then the timer erases the names the same night. So the undo must also take the
  close off the replay. The list is append-only and keeps only the first close of a business, so B387 must change it to know an
  undo and a later close
- **B654** already ends the link of a closed business at once (its `b654.md`), so nobody works on a job there in the 30 days
- **B660** (joining): the joined person's old row is erased the same way; their account is their own
