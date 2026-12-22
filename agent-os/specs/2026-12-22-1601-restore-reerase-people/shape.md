# Shape: Restore re-erases deleted accounts and erased members (B357)

## Why

B230 erases listed customers again after any restore. But B232 (owner erases a member) and B323
(Delete my account, #618) also erase personal data, and a restore from before them brings it
back: the person's name, phone, username, login email and password, live memberships and the
B232 per-business values. Review of #618 found the gap. B232 named it out of scope "as B230 for
customers" (issue #189); this item closes it. No API route, no app screen.

## What is listed (ids and times only, may sit in every backup forever)

- **Erased members**: `identity.erased_members (business_id, user_id, erased_at)` already lists
  every B232 erase and every per-business erase of a Delete my account. Nothing new
- **Deleted accounts** (new): `identity.deleted_accounts (user_id, deleted_at)`, primary key
  `user_id`. A deleted account has no business (and may have had none), so no `business_id`:
  a named exception in `business_isolation.sql` like `identity.users`. Same rules as the other
  two lists: signal-like, no audit trigger, no soft delete, RLS on, no policy, no grant,
  append-only for every role (trigger refuses update, delete, truncate). No foreign key (a
  restored copy may be older than the row)
- `identity.delete_my_account` adds the row in the same transaction (`on conflict do nothing`,
  so a retry keeps the first time). Backfill: every `identity.users` row whose `account.delete`
  audit row exists, with its `deleted_at`

## Doors (one migration, `20261222160100_restore_reerase_people.sql`)

- **`identity.erase_account_data(person, at)`**: the identity-wide steps of
  `delete_my_account` (users row personal columns and `deleted_at`, every invite to the person,
  `user_logins`, `email_codes`, auth phone, phone identity, sessions, refresh tokens,
  `saved_filters`, `messaging.settings`, push tokens) moved out, so the delete
  and the replay run the same steps. One change: it deletes push tokens itself (the B73 trigger
  only does on the first `deleted_at`; a copy may hold tokens of a row already deleted). Each
  step writes only when something is left. Granted to
  no one. `delete_my_account` is replaced with the same body calling it, plus the list row
- **`identity.re_erase_member(business, person, at)`** returns boolean: runs
  `identity.erase_member_data` again for one listed erase, unless the copy shows the person
  joined that business again after the erase (a membership created after `at`: B284 rejoin,
  new data given on purpose). Writes nothing when the copy is already clean (no live
  membership from before the erase, nothing personal left), so a second run is silent.
  `erase_member_data`'s list insert becomes `on conflict do nothing` (same key on replay).
  No permission check, no started-job refusal (the erase was already done). Granted to no one
- **`identity.re_erase_account(person, at)`** returns boolean: `erase_account_data` again, and
  the B232 steps in every business where the copy still has a live membership of the person.
  True when something personal was left. Granted to no one
- **`platform.re_erase()`** (B230) keeps its name and integer answer, now the number of
  customers, member erases and accounts erased again: customers first (as now), then accounts,
  then members in `erased_at` order (a person's identity goes at their last business, like the
  live erase). Accounts go first: a delete lists a member erase per business, and that erase
  clears the user's phone, which the account step needs to find open invites to it from
  businesses the person never joined. Still safe to run any number of times
- Audit: the existing triggers write the replay like the first erase (personal values
  `"changed"`). No `audit.columns` change

## Restore (scripts and runbook)

- `scripts/restore/erased.sh export <dir>` writes three CSVs of ids and times (read-only
  session as now): `erased_customers.csv`, `erased_members.csv`, `deleted_accounts.csv`
- `erased.sh apply <db name> [dir]` adds each file found to the copy's list
  (`on conflict do nothing`), runs `platform.re_erase()`, prints `re-erase: <n> erased again`.
  `restore.sh` always passes the dump folder (lists found there, else the copy's own)
- `scripts/restore-check.mjs` **erased** check also covers members and accounts (counts and ids
  only): a listed account with a name, phone, username, login, auth phone or live membership;
  a listed member erase with a live membership created at or before the erase. The row count
  check lets the tables a replay deletes from hold fewer rows only when the replay erased
  someone (`erased.sh apply <db> <dir>` writes the count to `<dir>/re_erase_count`, next to the
  manifest; `restore.sh` always passes the dump folder), and the two
  identity lists grow. A dir holding a single quote is refused (it goes in quotes in `\copy`)
- `infra/README.md` runbook: export and apply the folder, not one file

## Not changed

`identity.erase_member` behavior, `join_invite` and `create_business` (B356), the customer
erase, any API route or screen.
