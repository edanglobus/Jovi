# Shape: Past members and Erase on the web Team page (B305)

## Scope

The owner sees the techs who left the business on their own (B116) in a "Past members" list
under the web Team table, and erases one's data there when the person asks. Sources: Edan's
answer on issue #517 (2026-12-20: "Techs who left on their own: in V0. The owner can erase them
too. This needs a small API change and a Past members list on the web Team screen"; erase words
"Erases Dani's data in your business", B306), B232 (`eraseMember` already erases a person who
left), and the approved design `design/web/new-job-type-share-big-exports-and-past-members-web/`
(2026-12-21): Team / Team / Past members `254:13008` ("People who left on their own, owner only.
Erase data opens the confirm. Erased rows show “Removed person” and no button.") and Team / Past
members / Erase confirm `254:13358` ("Same confirm as B282 with the B306 words").

One new read route, its definer function, and the web section. The erase itself is unchanged.

## Route (contract first, `listPastMembers` in `packages/shared/src/contract/identity.ts`)

`GET /v1/past-members?businessId=`, id `listPastMembers`, tag `identity`, access `team.erase`
(owners only, the design's "owner only"; the same key as the erase it serves), `no-store` (the default; no ETag, B179 keeps `revalidate` for cheap reads)
(names and phones, as `listMembers`). Unpaged, as the team list (B114): a business has few.

- Answer 200: `{ pastMembers: PastMember[] }`, newest left first (then user id)
- `PastMember`: `userId`, `name` (null when erased here or never given), `phone` (null when
  erased here or none), `leftAt`, `jobs` (jobs of the business they still hold, any status,
  not deleted), `erasedAt` (null: not erased yet)
- 404 `not_found`: the caller is not in the business. 403 (no `team.erase`), 400, 401 from
  `errorsOf`

## Who is a past member (database)

Definer `identity.past_members(business) returns jsonb`, `search_path = ''`, granted only to
`jovi_api`; first `platform.can(business, 'team.erase')` else `insufficient_privilege` (same
answer for another business). The handler runs `assertCan` first, as `listMembers`.

- The person's **newest** membership in the business (by `created_at`, then id) has
  `deleted_at` set (no live membership there: a rejoined person is on the team list)
- It ended by **leaving**: `identity.leave_business` ended it, not `identity.erase_member`. An
  erase of a live membership ends it in the same transaction with the same time (`now_at`), so
  a membership whose `deleted_at` equals one of the person's `erased_members.erased_at` here
  ended by an erase and is left out (a tech turned off and then erased from the drawer, B282,
  is gone, as B282 says)
- Its role does not hold `business.manage` (the erase answers `protected_member` for them, so
  the list shows only people the owner can erase)
- `leftAt`: that membership's `deleted_at`
- `erasedAt`: the newest `erased_members.erased_at` for the person here when it is at or after
  that membership's `created_at` (the B284 rule: a rejoin makes a new person here); else null
- `name`: `identity.member_name(business, person)` (null after an erase, B232 and B284);
  `phone`: `identity.users.phone`, null when `erasedAt` is set (erased in your business, even
  when another business still holds it)
- `jobs`: through a jobs door like `jobs.open_job_counts` (a new
  `jobs.tech_job_counts(business)`, any status, `deleted_at is null`), not a read of
  `jobs.jobs` from identity code
- No new table or column, no index on an existing table

## Web: Past members section (team feature)

- Under the Team table, only when the shown business's actions (`useTeam().actions`) hold
  `team.erase` and the list has at least one row. No `team.erase`: the read is not sent
- Title "Past members", sub "People who left the business on their own. Their past jobs and
  money stay."
- Columns Person, Left, What stays, and the action:
  - Person: name with the phone under it; a nameless person shows the phone once (as the Team
    table); an erased one shows "Removed person" and no phone
  - Left: "Left on their own, Dec 3" (short date in the business time zone)
  - What stays: "38 jobs" ("1 job"); erased "9 jobs · erased Nov 1"
  - Action: "Erase data" (danger look); erased: muted "Erased", no button
- The read sits under `teamKey(businessId)` with the members and invites (`gcTime: 0`, read on
  every open) and is part of the page state: loading, error, offline and the 403 / 404 hide-all
  rule are the team page's

## Confirm (reuse B282's `EraseDialog`, design `254:13358`)

- "Erase data" opens the B282 confirm for that person: "Erase <first name>'s data?", "Erases
  <first name>'s data in your business" (B306), Keep data, Erase for good. A nameless person:
  the phone, as B282. `EraseDialog` takes plain props (name, busy, error, keep, confirm) so the
  drawer and the Past members section both use it
- The drawn confirm puts the B306 words in the body and names the button "Erase <name>'s data";
  the design note says "Same confirm as B282", so the B282 words and buttons stay (one confirm)
- Erase for good sends `eraseMember` once (busy ref, as B245); 200: every `teamKey(businessId)`
  query reads again, the confirm closes, the row shows "Removed person" and "erased <date>"
- Errors stay in the confirm with B282's words (`eraseErrorText`); 403 / 404 hide the team until
  Try again (`onLost`); an answer after the owner closed the confirm shows nothing (B258)

## Code

- Contract: `pastMemberSchema`, `listPastMembers` (exported from `@jovi/shared`; `test-writer`
  adds it to `identityRoutes` and runs `pnpm contract`)
- API `modules/identity`: `MembersRepo.listPast`, `listPastMembers` in `application/members.ts`,
  `members.repo.ts` (`identity.past_members`), the route in `members.routes.ts`
- Migration (build): `identity.past_members`, `jobs.tech_job_counts`; pgTAP
  `supabase/tests/past_members.sql`
- Web `features/team`: `api.ts` (`pastMembersQuery`), `past-members.ts` (row words, plain),
  `hooks/use-past-members.ts` (erase action state), `components/PastMembers.tsx`,
  `EraseDialog.tsx` (plain props), `use-member.ts` and `MemberDrawer.tsx` (pass props),
  `pages/team-page.tsx`, `src/i18n/en.ts` (`team.past.*`)

## Decisions (autopilot, inside Edan's #517 answer and the approved design)

- **Access `team.erase`**, not `team.manage`: "owner only" in the design, and the list exists to
  erase
- **Left on their own only**: a turned off tech erased from the drawer is not listed (B282: the
  row is gone); managers who left are not listed (the erase refuses them)
- **Same confirm as B282** (the design note), not the drawn button name
- **Hidden when empty**: no empty-state design, so no section

## Touches

- Folders: `packages/shared/src/contract` (identity), `packages/shared/src/index.ts`,
  `apps/api/openapi.yaml`, `apps/api/src/modules/identity`, `supabase/migrations` (one new
  file), `supabase/tests` (`past_members.sql`), `apps/web/src/features/team`,
  `apps/web/src/i18n`, `apps/web/AGENTS.md` (team line)
- Tables: none written. Read: `identity.memberships`, `identity.erased_members`,
  `identity.users`, `identity.role_permissions`, `jobs.jobs` (through the door)
