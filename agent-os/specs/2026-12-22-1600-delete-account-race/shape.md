# Shape: Delete my account race (B356)

Follow-up of B323 (#618, spec `../2026-12-22-0130-delete-my-account/`). Its shape said: "Not
locked: `join_invite` and `create_business` do not take the user row `for share`. A join racing a
delete is left for a follow-up". This is that follow-up. Security, no new route, no screen.

## The bug

`identity.delete_my_account` locks the caller's memberships, then their `identity.users` row
`for update`, then erases every business it can see. `join_invite` and `create_business` read the
user row with no lock. When the person has no membership yet, nothing makes them wait:

1. The join (or create) reads the user row: live
2. The delete runs and commits: it sees no membership, so it erases nothing there
3. The join (or create) inserts a live membership and commits

The deleted person now has a live membership (and with `create_business`, a live business they
own) that no erase covers. Their old token still works until it expires.

## The fix

One new migration `supabase/migrations/20261222160000_delete_account_race.sql`,
`create or replace` of both functions (copies of 20261221030000 and 20261219183100), changed
only where noted:

- `identity.join_invite`: read the user row `for share` right after the membership lock and
  **before** the invite row lock. Same order as `delete_my_account` (memberships, user, then the
  invites it scrubs), so a join and a delete never deadlock. The answers stay as today: no user
  row or a deleted one is `not_found` (404 `invite_not_found`)
- `identity.create_business`: read the user row `for share` after its two advisory locks. A
  deleted person answers `phone_not_verified` as today (409)
- Either order is then safe: the delete first, the other call waits and sees `deleted_at`; the
  other call first, the delete waits for its commit, then its next reads see the new membership
  and erase it (a business the person just created closes with them: sole owner)
- Grants unchanged (`jovi_api` only)

## Tests

Two connections, forced order (learnings 2026-12-14 [db-tests]): hold the person's
`identity.users` row, start the two calls one by one, wait until each waits, let go. Add an
`inOrderAtUserRow` (or a generic row) helper next to `inOrderAtJobRow` in
`apps/api/src/platform/testing/gate.ts`. Tests in
`apps/api/src/modules/identity/adapters/http/account-race.routes.db.test.ts` (`pnpm test:db`).
pgTAP runs in one session and cannot show the race.

## Touches

- Folders: `supabase/migrations` (one new file), `apps/api/src/modules/identity` (db test only),
  `apps/api/src/platform/testing` (gate helper)
- Tables: none changed in shape; functions `identity.join_invite`, `identity.create_business`
  read `identity.users` `for share`
