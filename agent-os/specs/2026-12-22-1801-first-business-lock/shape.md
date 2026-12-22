# Shape: First business lock (B363)

Follow-up of B356 (#636, spec `../2026-12-22-1600-delete-account-race/`), whose Out of scope left
"a person with no identity row". Database only: no new route, answer or screen.

## The bug

B356 makes `create_business` and `delete_my_account` wait for each other on the caller's
`identity.users` row. A login with a verified phone and no such row yet has nothing to lock:

- Create first: the delete sees no row, inserts one and hits the create's key: 500
- Delete first: the create goes on for a person who is now deleted and is stopped only by a later
  step, with a wrong answer (403)
- Two deletes at once: the second hits the first one's key: 500

## The fix

One migration, `create or replace` of both functions: insert the row with
`on conflict (id) do nothing`, **then** read it with the B356 lock. The unique key makes the
second call wait for the first one's commit, and its next read sees the result.

- `delete_my_account`: inserts a live row before its `for update` read; the erase step then marks
  it deleted, as for everyone else. The late insert goes away
- `create_business`: reads the row again `for share` after its insert, and checks `deleted_at`
  after that read

| First       | Second | First answers                | Second answers                                 |
| ----------- | ------ | ---------------------------- | ---------------------------------------------- |
| Create      | Delete | 201 created                  | 200, the new business in `closedBusinessIds`   |
| Delete      | Create | 200, `closedBusinessIds: []` | 409 `phone_not_verified`, nothing made         |
| Delete      | Delete | 200                          | 200, same `deletedAt`, `closedBusinessIds: []` |
| Join/Delete | Other  | join 404 `invite_not_found`  | delete 200                                     |

## Decisions

- No advisory lock: the unique key already makes them wait, and B356's row lock stays the one rule
- `join_invite` is not changed: with no user row it answers `not_found` and writes nothing (B130),
  so there is nothing to race. Same for `sign_up_account`: it makes a new person's row before they
  hold a token to delete with

## Touches

- Folders: `supabase/migrations` (one new file), `apps/api/src/modules/identity` (db test only),
  `apps/api/src/platform/testing` (export `inOrderAtRow`)
- Tables: none changed in shape; functions `identity.create_business`, `identity.delete_my_account`
