# Shape: Delete my account API (B323)

## Scope

Apple App Review 5.1.1(v): a person deletes their own account from inside the app. Sources:
backlog B323 (Edan, 2026-12-22, "Release basics" in `roadmap.md`: "erase own login and data;
open balances block it; a sole owner's business closes with it (export first, 30-day undo);
ledger and audit keep a 'Removed person' name"), the glossary ("Delete my account": a person
deletes their own login and personal data, not "erase", which the owner does), the approved
design `design/v4/v0-release/` (`phone-delete-account` 294:532, `web-delete-account` 308:2037:
"This removes your login, name, email and phone from Jovi. It cannot be undone", "Settle what
you owe or are owed first. You have $0.00 open", owner: "Settle up first: Dani owes $310 and
Mike is owed $85", "You own Bright Home Services, so the business closes too: techs lose
access") and product-spec 8 (soft delete, ledger and audit append-only, privacy).

Two routes, one definer that reuses the B232 erase. The screens are B324.

## Words

- **Sole owner of a business**: the caller's live, active membership there (live business)
  holds `business.manage` and no other active member holds it. A turned off owner is no
  co-owner, and a turned off caller closes nothing. The B116 `last_manager` rule
- **Open balance**: the sum of ledger entries of a tech not in a settlement (`ledger.tech_balances`,
  B320), not zero
- **Blocking businesses**: the caller's live memberships (active or turned off) in live
  businesses, plus a live business the person left where a job of theirs is still on the way or
  arrived (one rule for read and delete: the delete refuses it, so the read lists it). A
  business left with only a balance does not block: its balance stays for the owner to settle
  and reads as a removed person (B116, B232)

## Route 1: what deleting does (`getAccountDeletion`)

`GET /v1/me/account-deletion`, tag `identity`, access `signed_in`, `noBusinessCheck` (the
caller's own account, across their businesses, ADR 0010), `no-store`.

- Answer 200 `{ canDelete, businesses: AccountDeletionBusiness[] }`, by business name then id
- `AccountDeletionBusiness`: `businessId`, `name`, `closes` (the caller is its sole owner),
  `balances` (open balances that block, `{ techId, techName, balanceCents }`, `balanceCents` as
  Money: positive, the business owes the tech; `techName` null for a removed person),
  `startedJobs` (jobs there on the way or arrived: every tech's when it closes, else the
  caller's own)
- `balances`: a business that closes lists every tech of it with an open balance (the owner
  settles up first); any other business lists only the caller's own open balance
- `canDelete`: no business has a balance row or a started job
- Errors: 401, 503 `database_busy`

## Route 2: delete (`deleteMyAccount`)

`POST /v1/me/delete` (an erase is final, so POST, not a DELETE with a restore window, as
`eraseMember`), tag `identity`, access `signed_in`, `noBusinessCheck`, no body.

- Answer 200 `{ deletedAt, closedBusinessIds }`
- 409 `open_balance`: a blocking business has an open balance (as in route 1). Nothing changes
- 409 `started_job`: a listed business shows `startedJobs` above 0: the caller's own job on the
  way or arrived (the B232 erase rule), or any job so in a business that would close. Nothing
  changes
- 503 `database_busy`, 401
- A retry with a token still valid answers the first deletion (same `deletedAt`, no ids) and
  writes nothing

## Database: `identity.delete_my_account()` (definer, `search_path = ''`, `jovi_api` only)

Runs as `auth.uid()`, in one transaction, in this order:

1. Lock all the person's memberships by id (the B232 / B116 lock order), their user row, and
   the open jobs (accepted, on the way, arrived) that are theirs or in a business they manage,
   so a job can't start or close (a new ledger line) between the read and the writes. Already
   deleted (`identity.users.deleted_at` set): no checks and nothing closes, but steps 4 (only
   businesses they left) and 5 still run, each writing only what is left; answer the first
   `deletedAt`
2. Checks, nothing written on refusal: started job, then open balance (same reads as route 1,
   shared by one stable function `identity.account_deletion(person)` that route 1 also uses)
3. Each business the caller is the sole owner of closes: `identity.businesses.deleted_at` set;
   every member loses access at once (`platform.my_business_ids` already skips a deleted
   business) and their sessions end when no other live business is left
   (`identity.end_sessions_if_no_business`). Audit row `business.close`, ids only
4. Each business the person has any membership in (left ones too), not erased there yet: the
   B232 erase steps. Build moves them out of `identity.erase_member` into one door
   `identity.erase_member_data(business, person, at)` that both call, with no change of
   behavior for `eraseMember`: membership ends, open invites go, offers close, accepted jobs go
   back to Unassigned, GPS points, fix request notes, picked places and quiet hours go,
   `identity.erased_members` row (so `identity.member_name` answers null: "Removed person").
   Audit row `account.delete` with the person as actor, ids only (ADR 0011)
5. Identity, everywhere: `identity.users` soft deleted with name, phone and username null (the
   row stays: money, jobs and audit point at it); `identity.user_logins` row (login email and
   password hash) deleted; the person's open email codes deleted; auth phone and phone identity
   gone (as B232); every `auth.sessions` and `auth.refresh_tokens` row of the person deleted;
   saved filters and notification settings of the person deleted; every invite to the person
   (used by them, or to their phone or the phone of an invite they used, so one a B232 erase
   already cleared still counts; any business and state) keeps no name and no phone and
   none stays open (`identity.invites.name` and `phone` become nullable; an open invite still
   needs both)
6. A person with no membership at all still deletes: steps 4 and 3 do nothing; one audit row
   `account.delete` with no business (the `audit.log` business check gains this action, as the
   own-login actions of B37)

## Code

- Contract (`packages/shared/src/contract/identity.ts`, exported from `@jovi/shared`):
  `accountDeletionBusinessSchema`, `accountDeletionSchema`, `getAccountDeletion`,
  `deleteMyAccount`. `test-writer` adds both to `identityRoutes` and runs `pnpm contract`
- API `modules/identity`: `AccountRepo` port (`deletion(userId)`, `delete(userId)`),
  `application/delete-account.ts`, `adapters/db/account.repo.ts`, routes in a new
  `adapters/http/account.routes.ts`, wired in the module door
- Migration (build): `identity.account_deletion`, `identity.delete_my_account`,
  `identity.erase_member_data` and `identity.erase_member` rewritten on it (`create or replace`),
  the `audit.log` check; pgTAP `supabase/tests/delete_my_account.sql`

## Decisions (autopilot, inside B323 and the approved design)

- **Only live memberships block**: a business the person left cannot be settled by them, and
  blocking there would trap them (Apple asks that delete works). Listed for Edan too
- **Sole owner settles every tech first** (the web design's "Settle up first: Dani owes $310 and
  Mike is owed $85")
- **A sole owner's business with any started job blocks** (`started_job`, shown in the read):
  closing it would strand a tech on the way or arrived. Default chosen while `needs-edan` #623
  is open
- **Not locked**: `join_invite` and `create_business` do not take the user row `for share`
  (they would need a full copy each). A join racing a delete is left for a follow-up
- **A co-owner does not close the business**: another manager keeps it; the caller is erased
  there as any member
- **The API does not require an export**: "export first" is offered by the screens (B324,
  "Download my data") with the existing exports
- **Login gone at once** ("It cannot be undone"); the closed business is only soft deleted, so
  nothing in it is lost while Edan decides the undo (Out of scope)

## Touches

- Folders: `packages/shared/src/contract` (identity), `packages/shared/src/index.ts`,
  `apps/api/openapi.yaml`, `apps/api/src/modules/identity`, `supabase/migrations` (one new
  file), `supabase/tests` (`delete_my_account.sql`)
- Tables written: `identity.users`, `identity.user_logins`, `identity.memberships`,
  `identity.businesses` (`deleted_at`), `identity.erased_members`, `identity.invites`,
  `identity.email_codes`, `auth.users`, `auth.identities`, `auth.sessions`,
  `auth.refresh_tokens`, `audit.log`, and through the B232 erase: `jobs.job_events`,
  `jobs.picked_places`, `jobs.saved_filters`, `ledger.fix_requests`, `messaging.quiet_hours`,
  `messaging.settings`, dispatch offers and job assignment. Read: `ledger.entries`,
  `ledger.settlement_entries`, `jobs.jobs`, `identity.role_permissions`
