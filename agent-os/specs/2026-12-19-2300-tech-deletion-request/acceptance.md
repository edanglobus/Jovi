# Acceptance: Tech deletion request through the owner (B232)

Each line becomes one test with the same words. Tests are written before code.
Sources: issue #228 (Edan, 2026-12-18), product spec 8.6, ADR 0011, the B46, B64, B116 and B59
specs (see `shape.md`). Database lines are pgTAP in `supabase/tests/erase_member.sql`; route
lines call the app with fakes in `members.routes.test.ts`, plus one real database run in
`identity.routes.db.test.ts`. People: Olivia owns Key Pro, Dani is a tech of Key Pro (and in
some lines of Lock Co too).

## GPS points

- [ ] Given Dani moved Key Pro jobs to on the way and arrived with GPS points, when Olivia erases Dani, then every Key Pro event by Dani has a null lat, lng and accuracy
- [ ] Given that erase, when the events are read with the service role, then each event's job, statuses, user and time are the same and the only new event is the accepted job going back to new
- [ ] Given Dani also has points on a Lock Co job, when Olivia erases Dani in Key Pro, then the Lock Co points are unchanged
- [ ] Given another tech's points on the same Key Pro job, when Olivia erases Dani, then the other tech's points are unchanged

## Personal fields

- [ ] Given Key Pro is Dani's only business, when Olivia erases Dani, then Dani's name, phone and username are null, her login email and password are gone and she is a removed person
- [ ] Given Key Pro is Dani's only business, when Olivia erases Dani, then every session and refresh token of Dani is gone and her auth phone is cleared
- [ ] Given Dani is also active in Lock Co, when Olivia erases Dani in Key Pro, then Dani's name, phone, username, login and sessions are unchanged and she still reads Lock Co's rows
- [ ] Given Dani is turned off (not removed) in Lock Co, when Olivia erases Dani in Key Pro, then Dani's identity fields, login and auth phone are unchanged and her sessions end (B117)
- [ ] Given Dani left Lock Co earlier, when Olivia erases Dani in Key Pro, then her identity fields are erased as for her only business
- [ ] Given Dani has a fix request note, picked places and quiet hours in Key Pro and in Lock Co, when Olivia erases Dani in Key Pro, then the Key Pro note is null and the Key Pro picks and quiet hours are gone, and the Lock Co ones are unchanged

## Membership, jobs and offers

- [ ] Given Dani is active in Key Pro, when Olivia erases her, then the answer is erased and her Key Pro membership is not active and removed
- [ ] Given an open invite for Dani's phone in Key Pro, when Olivia erases Dani, then the invite stops working
- [ ] Given Dani holds an accepted job and a waiting offer in Key Pro, when Olivia erases her, then the job is new with no tech and the offer reads taken
- [ ] Given Dani holds an on the way or arrived job in Key Pro, when Olivia erases her, then the answer is member_has_started_job and nothing changes
- [ ] Given Dani already left Key Pro or was turned off, when Olivia erases her, then the answer is erased and her points and fields are erased

## Money stays, "Removed person"

- [ ] Given Dani has done jobs, ledger lines and a settlement in Key Pro, when Olivia erases her, then every ledger line, settlement, job amount and job tech id is the same as before
- [ ] Given Dani has unsettled lines, when Olivia erases her, then the owner's balances list Dani's tech id with the same cents and no name
- [ ] Given Dani is erased in Key Pro, when the owner closes Dani's week, then the settlement takes all her lines and her balance reads zero
- [ ] Given Dani is also active in Lock Co, when Olivia erases her in Key Pro, then Key Pro's member name for Dani is null and Lock Co's is still her name
- [ ] Given Dani is also active in Lock Co and has a fix request in Key Pro, when the owner reads Key Pro's fix requests, then Dani's request shows no tech name

## Audit log (ADR 0011)

- [ ] Given an erase, when Key Pro's audit log is read, then it has one team.erase row by Olivia naming Dani, and its before and after hold no value
- [ ] Given an erase, when every audit row the erase wrote is read, then none holds a GPS point, name, phone, username, email or note value
- [ ] Given Key Pro is Dani's only business, when Olivia erases her, then Key Pro's audit log has the identity.users row naming the deleted_at change

## Retry and refusals

- [ ] Given Dani is erased in Key Pro, when Olivia erases her again, then the answer is erased with the first erased time and no row or audit row is written
- [ ] Given a person who was never in Key Pro, when Olivia erases them, then the answer is not_found and nothing changes
- [ ] Given a co-owner who can manage Key Pro, when Olivia erases them, then the answer is protected_member and nothing changes
- [ ] Given Olivia, when she erases herself, then the answer is protected_member and nothing changes
- [ ] Given the erased members list, when anyone updates or deletes a row, then the database refuses

## Route (`POST /v1/members/erase`)

- [ ] Given the owner of the business, when they post erase for a tech, then the answer is 200 with the tech's business id, user id and erased time
- [ ] Given the database answers protected_member, when the owner posts erase, then the answer is 409 protected_member
- [ ] Given the database answers member_has_started_job, when the owner posts erase, then the answer is 409 member_has_started_job
- [ ] Given the database answers not_found, when the owner posts erase, then the answer is 404 not_found
- [ ] Given the caller's token does not list the business, when they post erase, then the answer is 404 not_found and the database is not called
- [ ] Given a caller without team.erase, when they post erase, then the answer is 403 and the database is not called
- [ ] Given no sign in, when someone posts erase, then the answer is 401
- [ ] Given a body with no user id, when the owner posts erase, then the answer is 400 validation_failed

## Permissions

- [ ] Given the permission catalog, when the keys are compared, then `identity.permissions` has `team.erase` (`permissionKeys` in `@jovi/shared` is checked by `permission-keys.test.ts`), and every live owner role holds it
- [ ] Given a tech of Key Pro, when they call identity.erase_member for another tech, then it is refused and nothing changes
- [ ] Given the owner of Lock Co, when they erase a person of Key Pro who is not in Lock Co, then it is refused or not_found and nothing in Key Pro changes
- [ ] Given a signed in person or the service role, when they call identity.erase_member or jobs.erase_member_points directly, then they may not; only the API role runs identity.erase_member
- [ ] Given the API role, the service role or a signed in person, when they read identity.erased_members, then they may not

## Out of scope

- **Owner button on Team member screen (design needed)**: phone and web; no approved design in
  `design/`
- **Apps show "Removed person"** for a null tech name on money rows (balances, ledger lines,
  settlements, reports): words through `t()`, no new design; today they show their own fallback
- **Values kept by design today**: the name and phone the owner typed on Dani's old invites
  (not null columns), hand-back reasons (append-only), ledger line reasons (append-only ledger),
  saved filter names (soft delete keeps the row). Erasing them needs schema changes and Edan's
  call (needs Edan)
- **Dani asking in the app herself** (self-service request, notice to the owner): Edan said it
  goes through the owner
- **Erased people in backups and restore re-erase** (issue #189, as B230 for customers);
  `identity.erased_members` keeps the ids for it
- **Global `jobs.erase_event_points(person)`**: stays unused; erasing across businesses would be
  one owner erasing another business's data
