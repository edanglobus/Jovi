# Shape: Team list with pending invites, resend and cancel (B114)

## Scope

The owner sees the whole team of one business: every active and disabled member with role,
percent and open jobs, and every pending invite, and can make a fresh link for an invite (resend)
or cancel it. All under `team.manage` ("Manage techs and split percents", owner only, 8.6). API
and database only: the web Team page is B103, which waits on this ("API: team list B114").

Fields follow the approved web design "Team / Team & roles"
(`design/web/new-business-setup-team-and-roles/team-team-and-roles-default.png`): person and
phone, role, takes jobs, share (percent), accepted (member) or offered (invite), "Invite sent
<date>"; plus active or disabled and open jobs from the backlog row.

## Routes

Written in `packages/shared/src/contract/identity.ts` and exported, **not** in `identityRoutes`
yet (drift test); `test-writer` adds them and runs `pnpm contract`.

| Method | Path                            | Id             | Access        | Answer                             | Errors                                                             |
| ------ | ------------------------------- | -------------- | ------------- | ---------------------------------- | ------------------------------------------------------------------ |
| GET    | `/v1/members?businessId=`       | `listMembers`  | `team.manage` | 200 `{ members: TeamMember[] }`    | 400, 403, 404 `not_found`                                          |
| GET    | `/v1/invites?businessId=`       | `listInvites`  | `team.manage` | 200 `{ invites: PendingInvite[] }` | 400, 403, 404 `not_found`                                          |
| POST   | `/v1/invites/{inviteId}/resend` | `resendInvite` | `team.manage` | 201 `{ invite, token }`            | 400, 403, 404 `not_found`, 409 `invite_used`, 409 `already_member` |
| POST   | `/v1/invites/{inviteId}/cancel` | `cancelInvite` | `team.manage` | 204                                | 400, 403, 404 `not_found`, 409 `invite_used`                       |

- `TeamMember`: `userId`, `name` (nullable), `phone`, `roleKey`, `roleName`, `manages`
  (role holds `business.manage`), `takesJobs` (role holds `job.accept`), `active`, `techPercent`
  (nullable: follows default), `percentInUse`, `openJobs`
- `PendingInvite`: `id`, `name`, `phone`, `techPercent`, `sentAt`, `expiresAt`, `expired`.
  Never the token or its hash
- Resend and cancel carry `businessId` in the body (as `closeJob`, `cancelJob`) so the API door
  checks the action before the database is called. Resend answers `inviteSchema` + `token` like
  `createInvite`
- Two lists, not one "team" document: each is one plain REST read, and B103 loads both

## Decisions (autopilot, small and reversible)

- **Resend = a new link** (ADR 0020 point 7, B119 is V1): the token is stored only as a hash
  (B08), so the old link can't be sent again. Resend makes a new invite with the same phone,
  name and percent, 7 days from now, and replaces the old one exactly as `create_invite` does for
  the same phone (old `deleted_at` set, same advisory lock). The answer's token is shown once; the
  app builds the link and opens the share sheet (B38). The invite id changes; the list is read
  again after
- **Expired invites stay listed** with `expired: true` until resent or canceled: resend is most
  useful for them. Used, canceled and replaced invites leave the list
- **Cancel** sets `deleted_at` (the same mark as replaced; join already answers `expired` for
  it). Canceled or replaced again: same answer, no update, so no audit row. A used invite: 409
  `invite_used` (the tech joined; disable them instead, B29)
- **Open jobs** = jobs of this business with `tech_id` = the member and status `accepted`,
  `on_the_way` or `arrived`, not deleted (the glossary's taken statuses, as `free_techs`). Read
  through a cross-module door `jobs.open_job_counts(business uuid)` (definer, granted to no one,
  supabase/AGENTS.md), so identity does not read jobs tables itself
- **Members listed**: active and disabled; a removed membership or removed person is left out.
  Order: `manages` first ("Owner sits above technicians"), then active, then disabled, by name
- **Percent for an owner**: shown as stored (a close of the owner's own job uses it too). The
  design's "—" for the owner is B103's display choice from `manages`
- **Functions** (new migration, timestamp >= 20261215072000): `identity.team_members(uuid)`,
  `identity.pending_invites(uuid)`, `identity.resend_invite(uuid, uuid, bytea)`,
  `identity.cancel_invite(uuid, uuid)`; security definer, `platform.can(business,
'team.manage')` first (else `insufficient_privilege`, same for another business), granted only
  to `jovi_api` (ADR 0014), listed in `business_isolation.sql`. Writes answer `{outcome, ...}`:
  resend `resent | used | already_member | not_found`, cancel `canceled | used | not_found`
- **Audit**: the existing `audit.capture_change` trigger on `identity.invites` logs the replace
  and insert; phone, name and token hash are personal (no values). Reads write nothing
- **Module**: `apps/api/src/modules/identity` only: use cases in `application/` (team list next
  to `members.ts`, resend and cancel next to `invites.ts`, reusing the B08 token maker in
  `adapters/crypto/invite-token.ts`), repos in `adapters/db/`, routes in `adapters/http/`
  (`members.routes.ts`, `invites.routes.ts`), wired in `identity/index.ts`. `app.ts` and
  `server.ts` unchanged

## Touches

`apps/api/src/modules/identity`, `packages/shared/src/contract/identity.ts`,
`packages/shared/src/index.ts`, `apps/api/openapi.yaml`, `supabase/migrations` (new),
`supabase/tests` (`team_list.sql` new, `business_isolation.sql`),
`agent-os/standards/testing/permission-matrix.md` (row names B114); tables read:
`identity.memberships`, `identity.users`, `identity.roles`, `identity.role_permissions`,
`identity.businesses`, `jobs.jobs` (read only, through the door); table written:
`identity.invites` (update `deleted_at`, insert; no schema change); functions
`identity.team_members`, `identity.pending_invites`, `identity.resend_invite`,
`identity.cancel_invite`, `jobs.open_job_counts` (all new)

## Out of scope

- See `acceptance.md`
