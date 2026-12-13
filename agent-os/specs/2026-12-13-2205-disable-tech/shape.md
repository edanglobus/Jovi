# Shape: Disable a tech ends their sessions (B29)

## Scope

8.6 and V0 acceptance (Security): "Disabling a tech revokes all their sessions within one
minute" and "disabling a tech revokes all sessions at once but keeps history". This slice is
the API and database side of disabling a tech. The screen comes with the team screens later.

## Routes

| Method | Path                  | Access        | Errors                                                                                    |
| ------ | --------------------- | ------------- | ----------------------------------------------------------------------------------------- |
| POST   | `/v1/members/disable` | `team.manage` | 400 `validation_failed`, 403 `permission_denied`, 404 `not_found`, 409 `not_a_technician` |

- Body: `businessId` (ADR 0010: the call names the business; `team.manage` checked in it),
  `userId`. Answer 200: `member` (`businessId`, `userId`, `active: false`)
- Ids in the body, not the path, as the other identity routes

## Decisions (autopilot, small and reversible)

- **Disabled = `memberships.active = false`** (the column B03 made). The row, its jobs and
  history stay (8.6 "keeps history"). Live RLS (`my_business_ids()`, `can()`) drops the
  business at once, so the tech's current access token reads and writes nothing of it from
  the same moment, well inside the one minute
- **Sessions end at once**: the same database call deletes the person's rows in
  `auth.sessions` and `auth.refresh_tokens` (Supabase), so no refresh works and the app must
  sign in again. "All their sessions" is all of them, also when the person works for another
  business too: they sign in again by SMS and keep that business (the new token holds only
  active memberships)
- **Only technicians**: an owner or another role answers 409 `not_a_technician`, so an owner
  can't lock out themselves or a co-owner through this route
- **Again on a disabled tech**: answers 200 and does nothing else. Sessions end only when the
  membership changes, so a past employer can't keep signing the person out of a business they
  joined since (security review)
- **Open invites** for the tech's phone in that business stop working, so they can't join back
  on their own (join turns a disabled membership on, B08)
- **Not found**: no membership, a removed one, a removed person, or a business the caller is
  not in answers 404 (the API checks `assertCan` first, the database checks `can()` again)
- **Turn back on**: not here. A new invite already brings a disabled tech back (B08)
- **Function** `identity.disable_member(business, member)`, security definer, granted only to
  `jovi_api` (ADR 0014). The membership change is in the audit log by its trigger, with the
  owner as actor

## Out of scope

- See `acceptance.md`
