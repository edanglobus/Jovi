# Acceptance: Team list with pending invites, resend and cancel (B114)

Each line becomes one test with the same words. Tests are written before code.
Traces: product-spec 8.6 ("Manage techs and split percents": owner only; disabling keeps
history; code checks actions; a row the caller may not see is 404), F18 and section 6 (owner sets
up techs with name, phone, percent; techs join only by owner invite, 7 days), ADR 0020 point 7
(the owner shares the invite link from their phone, no SMS), the approved web design "Team / Team
& roles" (`design/web/new-business-setup-team-and-roles`: person, phone, role, takes jobs, share,
accepted or offered, invite sent date), V0 acceptance Security (permission rows with denied
cases), the B114 backlog row. Database lines become pgTAP in `supabase/tests/team_list.sql`; API
lines become vitest in `apps/api/src/modules/identity/`.

## Members (database)

- [ ] Given an owner, two active techs and one disabled tech, when the owner reads the team, then they get all four with name, phone, role key and name, active, percent and percent in use
- [ ] Given a team, when it is read, then members who manage the business come first, then active members, then disabled ones, each by name
- [ ] Given a tech at 40% and a tech who follows the default of 35%, when the team is read, then the first shows techPercent 40 and in use 40, the second techPercent null and in use 35
- [ ] Given the owner and a technician, when the team is read, then the owner has manages true and the technician false, and both show takesJobs from their role's `job.accept`
- [ ] Given a tech holding one accepted, one on the way and one arrived job, and also one done, one canceled, one offered and one deleted job, when the team is read, then their openJobs is 3
- [ ] Given a disabled tech who still holds an arrived job, when the team is read, then they show active false and openJobs 1
- [ ] Given a tech who serves businesses A and B with open jobs in both, when the owner of A reads the team, then openJobs counts only A's jobs and nothing of B is shown
- [ ] Given a removed membership or a removed person, when the team is read, then they are not listed
- [ ] Given a team read, when the audit log is read, then no row was written

## Pending invites (database)

- [ ] Given an open invite, a used one, a canceled one and one replaced by a newer invite, when the owner reads the invites, then only the open one and the newer one are listed, newest first, with name, phone, percent, sent and expiry times
- [ ] Given an open invite older than 7 days, when the invites are read, then it is listed with expired true
- [ ] Given an invite list, when it is read, then no token or token hash is in the answer

## Resend (database)

- [ ] Given a pending invite, when the owner resends it with a new token, then a new invite with the same phone, name and percent expires 7 days from now, the old one is replaced, and the old token can no longer join
- [ ] Given an expired pending invite, when the owner resends it, then the new invite works and the tech can join with the new token
- [ ] Given a used invite, when the owner resends it, then the answer is used and nothing changes
- [ ] Given a canceled, replaced or unknown invite, or an invite of another business, when the owner resends it, then the answer is not_found and nothing changes
- [ ] Given a pending invite whose phone has since become an active member, when the owner resends it, then the answer is already_member and nothing changes
- [ ] Given a resend, when the audit log is read, then it has the replaced invite's update and the new invite's insert, with the owner as actor and no phone, name or token values

## Cancel (database)

- [ ] Given a pending invite, when the owner cancels it, then it leaves the list and its token can no longer join
- [ ] Given a canceled or replaced invite, when the owner cancels it again, then the answer is canceled, nothing changes and no audit row is written
- [ ] Given a used invite, when the owner cancels it, then the answer is used and nothing changes
- [ ] Given an unknown invite or an invite of another business, when the owner cancels it, then the answer is not_found and nothing changes

## Permissions (database)

- [ ] Given a tech of the business, when they read the team or the invites, or resend or cancel an invite, then the database rejects it
- [ ] Given an owner of another business, when they read this business's team or invites, or resend or cancel its invite, then the database rejects it
- [ ] Given a disabled tech, when they read the team, then the database rejects it
- [ ] Given the four new functions, when their grants are checked, then only `jovi_api` may run them, and the jobs open-count door is granted to no one
- [ ] Given the `authenticated` role, when it selects from identity.invites, then it is refused

## API

- [ ] Given an owner, when they list members, then they get 200 with the members as the database answers them
- [ ] Given an owner, when they list invites, then they get 200 with the pending invites and no token
- [ ] Given an owner, when they resend a pending invite, then they get 201 with the new invite and a new token, and the token's hash is what the database stored
- [ ] Given an owner, when they resend a used invite, then they get 409 invite_used
- [ ] Given an owner, when they resend an invite whose phone is an active member, then they get 409 already_member
- [ ] Given an owner, when they resend or cancel an unknown invite, then they get 404 not_found
- [ ] Given an owner, when they cancel a pending invite, then they get 204, and again 204 when they send it again
- [ ] Given an owner, when they cancel a used invite, then they get 409 invite_used
- [ ] Given a tech, when they call any of the four routes, then they get 403 permission_denied and the database is not called
- [ ] Given a business the caller is not in, when they call any of the four routes for it, then they get 404 not_found and the database is not called
- [ ] Given a signed-in person with no business, when they call any of the four routes, then they get 403 no_business
- [ ] Given a missing or non-UUID businessId or inviteId, when a route is called, then the answer is 400 validation_failed

## Out of scope

- **Resend by SMS** (B119): SMS is V1 (ADR 0020). Resend here makes a new link; the app shares
  it from the owner's phone (B38, B130). The API sends nothing
- **Login email on the team list** (B130 choice 1, draft PR 209): added once Edan approves B130
- **"Last active"** (design column): Jovi keeps no last-seen time today; needs its own item
- **"Also works for <other business>"** (design, second line under a name): shows one business
  another business's name; Edan #231: never shown, dropped from the team list
- **Screens**: web Team page is B103; the phone has no approved team design yet
- **Roles and permissions matrix** (design "Roles & permissions"), changing a role, dispatcher or
  partner roles (V1, V2), and the "Dispatcher + tech" row of the design
- **Disable, re-enable and percent changes**: B29, B111, B110 (done); this item only reads them
- **Paging**: a team is a few people (pilot 2-3 techs); the lists are unpaged
