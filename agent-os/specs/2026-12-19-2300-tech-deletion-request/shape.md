# Shape: Tech deletion request through the owner (B232)

## Source

- Issue #228, Edan's answer (2026-12-18): "A tech's deletion request goes through the owner:
  erase GPS points and personal fields, keep money and ledger lines with a 'removed person'
  label"
- `reference/product-spec.md` 8.6 (removing someone ends access and keeps history; audit log;
  ledger append-only; soft delete with restore), ADR 0011 (personal values live where a deletion
  request can erase them; `audit.columns` marks them)
- B64 (`../2026-12-15-0628-erase-job-gps/`, left `jobs.erase_event_points(person)` waiting for
  this), B46 (`../2026-12-13-2320-remove-person-sessions/`: setting `identity.users.deleted_at`
  ends sessions, clears the auth phone and writes one audit row per business with a live
  membership), B116 (`../2026-12-19-0215-tech-leaves-business/`: how a membership ends), B29 /
  B117 (`identity.disable_member`, `protected_member`, session rule), B59 / B230 (customer erase,
  `platform.erased_customers`)

## Scope

The owner presses "Erase" for a person of their business (the person asked them). In that one
business the API erases the person's GPS points and personal fields and ends their membership.
Their jobs, amounts, ledger lines, settlements and balance stay; every reader that names a tech
answers no name for them from then on, which the apps show as "Removed person". If the business
was the person's last one, their identity fields (name, phone, username, login email and password)
are erased too and they become a removed person (B46). API and database only.

## Route (contract first, `eraseMember` in `packages/shared/src/contract/identity.ts`)

`POST /v1/members/erase`, id `eraseMember`, tag `identity`, access `team.erase` (new action).
POST, not DELETE: an erase is final (same as `eraseCustomer`).

- Body: `{ businessId: uuid, userId: uuid }`
- 200: `{ member: { businessId, userId, erasedAt } }` (`erasedMemberSchema`). Never says whether
  the person is in other businesses (that is the person's business, not this owner's)
- 404 `not_found`: caller not in the business, or the person never had a membership in it
- 409 `protected_member`: the person's role holds `business.manage`, or the person is the caller
- 409 `member_has_started_job`: the person holds an `on_the_way` or `arrived` job of the business
- 403 from `errorsOf` (no `team.erase`), 400, 401 as every permission route
- Sending it again answers 200 with the newest `erasedAt` and writes nothing (B284: a rejoin
  after it makes a new erase)

Handler: `assertCan(caller, businessId, "team.erase")` first, then the repo calls the definer;
the definer checks `platform.can` live again (token claims can be an hour old).

## Database

Two migrations after pre-develop's newest `20261219220300` (open PR #403 holds
`20261219050000`-`050200`, earlier). No index or check on an existing table.

- **`20261219230000_team_erase_action.sql` (in the spec commit)**: action `team.erase` ("Erase a
  team member's personal data on their request") in `identity.permissions`; every live `owner`
  role gets it (as `customer.erase`); new businesses get it through `create_business` (every
  catalog key). It lands with the shared key because the contract's `access` needs the key and
  `permission-keys.test.ts` compares the key list with the catalog (pre-push runs it); the two
  catalog pgTAP lists (`identity_schema.sql`, `business_isolation.sql`) gained the key with it
- **`20261219230100_erase_member.sql` (build)**: everything below
- **Table** `identity.erased_members (business_id, user_id, erased_at)`, key
  `(business_id, user_id)`: signal-like like `platform.erased_customers` (ids and a time, no
  personal value), RLS on, no policy, no grant, append-only for every role (trigger refuses
  update, delete, truncate), no audit trigger (excluded by exact name in `audit_log.sql`). It
  marks the erase for name readers and for re-erasing a restored backup
- **Door** `jobs.erase_member_points(business, person) returns integer`, definer, granted to no
  one: nulls `lat`, `lng`, `accuracy_m` of `jobs.job_events` where `user_id = person` and the job
  is in that business (soft-deleted jobs too), only rows that still have a point. Business
  scoped on purpose: another business's events are not this owner's to erase. The global
  `jobs.erase_event_points(person)` stays unused (Out of scope)
- **`identity.member_name(business, person)`** replaced (same body plus): null when the person
  has a row in `identity.erased_members` for that business. Every board, calendar, job, balance,
  ledger, settlement, report and export reader goes through it, so all read "no name"
- **`ledger.fix_request_answer(f)`** replaced from `20261215103400`: `tech_name` through
  `identity.member_name(f.business_id, f.tech_id)` (today it reads `identity.users.name`
  directly, so a person still live elsewhere would keep their name here)
- **`identity.erase_member(business, member) returns jsonb`**, definer, `search_path = ''`,
  granted only to `jovi_api`. Answers `{outcome, member}`:
  `erased | protected_member | member_has_started_job | not_found`; only `erased` names the
  member (`business_id`, `user_id`, `erased_at`)
  1. `platform.can(business, 'team.erase')` else raise `insufficient_privilege` (same answer for
     another business)
  2. No membership row of the person in the business, live or ended: `not_found`, before any
     lock (the caller locks nothing for someone outside their business)
  3. Lock all the person's memberships in id order (as `disable_member`), so two owners erasing
     the same person in two businesses at once see each other's change; then read the newest
     membership here
  4. A row in `identity.erased_members`: `erased` with its `erased_at`, nothing written
  5. The person is the caller, or their newest membership's role holds `business.manage`:
     `protected_member`
  6. A live job of the business with `tech_id = person` in `on_the_way` or `arrived`:
     `member_has_started_job`, nothing changes
  7. Keep the person's phone, then decide **last business**: no other membership with
     `deleted_at is null` (active or turned off) in a live business. If last:
     `identity.users` set `deleted_at = coalesce(deleted_at, now())`, `name`, `phone`,
     `username` null; delete their `identity.user_logins` row (email and password hash). The
     erase itself also sets `auth.users.phone` (and `phone_confirmed_at`) null and deletes the
     person's `auth.identities` rows with provider `phone` (the B36 trigger that did this was
     dropped in `20261219183100`). This runs before the membership ends, so the B46 trigger
     writes this business's audit row too. If not last, `identity.users`, the login and the
     auth phone are not touched: the other business still knows the person
  8. The membership, if live: `active = false, deleted_at = now()`; open invites for the kept
     phone in the business stop (`deleted_at`); `dispatch.close_open_offers`, then
     `dispatch.unassign_not_started` (B261 order); then `identity.end_sessions_if_no_business`
  9. `jobs.erase_member_points(business, person)`
  10. The person's other personal values in the business (columns marked personal in
      `audit.columns`, on rows that are theirs and may change): `ledger.fix_requests.note` set
      null; their `jobs.picked_places` and `messaging.quiet_hours` rows deleted (no
      `deleted_at`, settings and a lookup list)
  11. Insert `identity.erased_members` (now), then one `audit.record(business, auth.uid(),
      'team.erase', 'identity.erased_members', person, null, null, null)` row (ids only). Each
      update above also writes its own trigger rows, personal columns as "changed" (ADR 0011)

## Money and "Removed person"

`ledger.entries`, `ledger.settlements`, `ledger.settlement_entries`, `jobs.jobs.tech_id` and
`closed_by` are not touched: same cents, same lines, same balance, the owner can still close the
person's week (B116 lines). The name readers answer `techName: null` for the person in that
business (contract text already says "null when the person was deleted"). On money rows the
tech id is always set, so `null` there means a removed person; the apps' words for it are a
follow-up (Out of scope).

## Decisions (autopilot, inside Edan's answer; small, safe side)

- **New action `team.erase`**, not `team.manage`: an erase is final, as `customer.erase` is
  split from `customer.view`. Owners only (8.6 gives techs no team rights)
- **Only `business.manage` is protected**: a manager whose role holds `team.manage` but not
  `business.manage` can be erased. Protecting owners only is deliberate (the spec's
  `protected_member` rule, as B117)
- **Business scoped**: points, notes, picks and the name label are erased in the pressing
  business only. Identity fields are erased only when no other live membership is left;
  otherwise the other business still sees its member as before
- **Started jobs refuse** (409), like customer erase refuses an open job: the owner takes them
  back first (#333). Accepted jobs go back to Unassigned and waiting offers close, as leave
- **Already left or turned off** members can be erased (the request often comes after leaving)
- **The person is not told** and the answer leaks nothing about their other businesses

## Touches

- Folders: `packages/shared/src/contract` (identity), `packages/shared/src/permissions.ts`,
  `apps/api/openapi.yaml`, `apps/api/src/modules/identity` (application, adapters/db,
  adapters/http), `supabase/migrations` (new `20261219230000`, `20261219230100`),
  `supabase/tests` (`erase_member.sql`, catalog lines in `identity_schema.sql` and
  `business_isolation.sql`, `audit_log.sql` exclusion),
  `supabase/AGENTS.md`, `agent-os/product/glossary.md`
- Tables written: `identity.permissions`, `identity.role_permissions`, `identity.erased_members`
  (new), `identity.memberships`, `identity.users`, `identity.user_logins`, `identity.invites`,
  `jobs.job_events`, `ledger.fix_requests`, `jobs.picked_places`, `messaging.quiet_hours`,
  `audit.log`, `auth.users` (`phone`, `phone_confirmed_at`), `auth.identities` (phone rows
  deleted), `auth.sessions`, `auth.refresh_tokens`; through doors `jobs.jobs`,
  `dispatch.job_offers`. Functions replaced: `identity.member_name`,
  `ledger.fix_request_answer`
- App and web: none
