# Shape: Re-enable a disabled tech; disable checks permissions (B111)

## Scope

The owner turns a disabled tech back on: the same membership is active again, with no new
invite. And `identity.disable_member` stops asking for the role name `technician`: it asks what
the person may do, so a future partner or dispatcher (8.6) can be disabled too, while no one who
manages the business can be locked out. Both under `team.manage` ("Manage techs and split
percents", owner only). API and database only: the team list is B114, the web form B103.

## Routes

| Method | Path                  | Access        | Errors                                                                                    |
| ------ | --------------------- | ------------- | ----------------------------------------------------------------------------------------- |
| POST   | `/v1/members/enable`  | `team.manage` | 400 `validation_failed`, 403 `permission_denied`, 404 `not_found`, 409 `protected_member` |
| POST   | `/v1/members/disable` | `team.manage` | 400 `validation_failed`, 403 `permission_denied`, 404 `not_found`, 409 `protected_member` |

- `enableMember` body: `businessId`, `userId` (ids in the body, as `disableMember`). Answers 200
  `{ member: memberSchema }` with `active: true`. Sending it again answers the same
- `disableMember`: same body and answer. Only its 409 code and its `when` change. No client
  reads `not_a_technician` yet (grep: only the API and its tests), so the rename is safe now
- `enableMember` is written in `packages/shared/src/contract/identity.ts` and exported, but not
  in `identityRoutes` until the handler exists (drift test)

## Who may be disabled (the permission rule)

- The caller needs `team.manage` in the business (API `assertCan`, then `platform.can()` again
  in the function)
- The person must not hold `business.manage` there (by `identity.role_permissions` of their
  role, any role name): 409 `protected_member`. This keeps an owner from locking out a co-owner,
  and means the last `business.manage` holder can never be disabled, so a business never loses
  its last manager
- The person must not be the caller: 409 `protected_member`. Today the only `team.manage` role
  is owner, already caught by the rule above; this guards a future role with `team.manage` but
  not `business.manage`
- Anyone else (technician, a future partner or dispatcher, a custom role) can be disabled

## Decisions (autopilot, small and reversible)

- **Re-enable keeps the old percent and role**: the row was kept ("keeps history", 8.6), so
  re-enable only sets `active = true`. The owner changes the percent with B110. A new invite
  still works as before and resets the role to technician with the invite's percent (B08)
- **Same guard on re-enable**: a disabled member whose role holds `business.manage` answers 409
  `protected_member`. Such a row can't be made through the API today; the guard keeps a future
  `team.manage`-only role from turning a manager back on
- **Phone or person removed**: membership follows the person (`user_id`), not the phone, so a
  changed phone doesn't matter. A removed person (`users.deleted_at`), a removed membership, or
  someone not in the business answers 404 `not_found` (same as disable; a removed person comes
  back only by restore, B36)
- **No sessions touched** on re-enable. Live RLS (`my_business_ids()`, `can()`) opens the business
  at once; the access token hook already builds claims from active memberships, so the next
  token (refresh up to 1 hour, or sign in) lists it
- **Invites**: none made. An invite the owner sent while the tech was disabled stays; using it
  after re-enable changes nothing (join only turns on a disabled row)
- **Already active**: 200 with the member, no update, so no audit row
- **Audit**: the existing `audit.capture_change` trigger on `identity.memberships` logs `active`
  (not personal) with the owner as actor. No new audit code
- **Functions**: new `identity.enable_member(business uuid, member uuid)` and replaced
  `identity.disable_member(business uuid, member uuid)` (`create or replace`, same signature,
  session and invite lines unchanged). Security definer, granted only to `jovi_api` (ADR 0014),
  listed in `business_isolation.sql`. Answers `{outcome, member}`:
  `enabled | disabled | protected_member | not_found`; only `enabled`/`disabled` name the member
- **Module**: `apps/api/src/modules/identity` only: `application/members.ts` (use case
  `enableMember`), `adapters/db/members.repo.ts` (`enable`), `adapters/http/members.routes.ts`,
  wired in `identity/index.ts`. `app.ts` and `server.ts` unchanged

## Touches

`apps/api/src/modules/identity`, `packages/shared/src/contract/identity.ts`,
`packages/shared/src/index.ts`, `apps/api/openapi.yaml`, `supabase/migrations` (new),
`supabase/tests` (`re_enable_tech.sql` new, `disable_tech.sql` code rename, `business_isolation.sql`),
`agent-os/standards/testing/permission-matrix.md`, `agent-os/specs/2026-12-13-2205-disable-tech`
(Changed later note); tables: `identity.memberships` (update only, no schema change); functions
`identity.enable_member` (new), `identity.disable_member` (replaced)

## Out of scope

- See `acceptance.md`
