# Shape: Web Team page (B103, W7, first slice)

## Scope

The owner manages the team from the web: sees every member and pending invite, invites a tech
by phone and copies the join link, makes a new link or cancels an invite, disables a tech or
turns them back on, and changes a tech's share. Sources: product spec 8.6 ("Manage techs and
split percents": owner yes, others no), F18 and section 6 (techs with name, phone, percent; join
only by invite, 7 days), ADR 0020 point 7 (no SMS: the owner sends the link themselves), v0
acceptance F18 and F4 (whole percents 0-100), and the approved designs
`design/web/new-business-setup-team-and-roles/` (Team & roles `154:9579`, Invite person modal
`154:10324`, Step 3 name field `154:9513`) and `design/web/settings/` (Team & settings `72:3848`:
Active and Invited pills, "Invite a tech").

**This PR is the Team page only.** Settings (business details, default split, job types) is a
follow-up row: together they are well over 1500 lines, and the default split has no read route
yet (see below). The `/settings` route stays Coming soon.

Web only. No API, contract or database change: every call below is served.

## Routes used (no change)

| Route                                  | Use                                                                                    |
| -------------------------------------- | -------------------------------------------------------------------------------------- |
| `GET /v1/members` (B114)               | Rows: name, phone, role, takes jobs, active, `techPercent`, `percentInUse`, `openJobs` |
| `GET /v1/invites` (B114)               | Pending invites: name, phone, share, `sentAt`, `expired`. Never a token                |
| `POST /v1/invites` (B08)               | Invite: phone, name, optional `techPercent` (none: business default). Token comes once |
| `POST /v1/invites/{id}/resend` (B114)  | A new link for a pending invite (old link stops). Token comes once                     |
| `POST /v1/invites/{id}/cancel` (B114)  | Cancel a pending invite; 204                                                           |
| `POST /v1/members/disable` (B29, B117) | Disable; 409 `protected_member` for those who manage the business                      |
| `POST /v1/members/enable` (B111)       | Turn back on with the same role and share                                              |
| `POST /v1/members/percent` (B110)      | Set the tech's share, or null to follow the business default. Counts for later closes  |

All need `team.manage`. The page shows the first business with `team.manage`
(`viewAllBusiness(businesses, "team.manage")`), as other owner pages do.

## Page (from the designs)

- Header "Team", line "4 people · 1 invite pending", button "Invite a tech"
- One table: members first (API order: those who manage, active, disabled), then pending invites
  (API order, newest first). Columns from Team & roles: Person (name, phone under it), Role,
  Takes jobs, Tech share, Status, and a last column that holds "Invite sent Dec 15" for invites
- Status pills: Active, Disabled, Invited, Expired. The design's "Accepted"/"Offered" pair is
  not used: "Offered" is a job status in the glossary; the Team & settings design's "Active" and
  "Invited" say the same without the clash
- Tech share: "40%", "35% · default" when `techPercent` is null, "—" for those who manage
- Footer note as the design: "Invited = link made, not joined yet"
- Page states: loading, error with Try again, offline, as `pageState()`

## Invite (design Invite person modal, on the existing `Dialog`)

- Fields: Phone number, Name (Step 3 design; the API needs it), Tech share (empty: business
  default). No role chips: invites make technicians only; dispatcher and owner invites need roles
  the API does not have (V1)
- The design's "They get a text with a link" is not true in V0 (ADR 0020). After 201 the dialog
  shows the join link with "Copy link" and says to send it yourself; the link is shown only then
- The link is built by one function, `inviteLink(token)` in `@jovi/shared`, so the phone join
  sheet (B38) reads the same format. Default `jovi://join?token=<token>` (the app's scheme); the
  final format (an https link opens better in text apps) is B38's
- `Dialog` gets an optional `role` (`dialog` for forms; `alertdialog` stays the default)

## Rows

- An invite row has "New link" (resend: shows the new link the same way) and "Cancel invite"
  (a confirm `Dialog`, then cancel)
- A member row that does not manage the business opens a member `Drawer` (the web's row pattern,
  as Money's tech drawer): name, phone, role, open jobs; Tech share field with Save; "Disable"
  for an active member (confirm `Dialog`), "Turn back on" for a disabled one. A disabled
  member's share is not editable (`setMemberPercent` answers 404 for them)
- After any change the members and invites are asked again (one query key per business)

## Web layout (`apps/web/src/features/team`, new)

- `team.ts`: plain logic, node tests: rows from members and invites, header counts, status and
  share text, invite form checks (phone with `toE164`, name, whole share 0-100), error code to
  message
- `api.ts`: the eight calls through `getApi()` and `valueOrThrow`
- `hooks/use-team.ts` (queries under `["team", businessId]`), `hooks/use-team-actions.ts`
  (mutations; each invalidates `["team", businessId]`)
- `components/TeamTable.tsx`, `InviteDialog.tsx`, `InviteLink.tsx`, `MemberDrawer.tsx`,
  confirms on the existing `Dialog`; `pages/team-page.tsx` + `TeamPanel` (page without hooks)
- `src/routes/team.tsx` renders the page instead of Coming soon
- A small `TextField` in `src/features/ui` (label, value, hint, error in place); the web has none
- `phoneText` moves down from `features/customers` to `features/ui` (team needs it too)
- Every word through `t()`; words fit any service business ("tech", "team", "share")

## Touches

- Folders: `apps/web/src/features/team` (new), `apps/web/src/features/ui` (`TextField`,
  `Dialog` role, `phoneText`), `apps/web/src/features/customers` (`phoneText` import only),
  `apps/web/src/routes/team.tsx`, `apps/web/src/i18n`, `packages/shared/src/invite-link.ts`
  (new) and its export, `apps/web/AGENTS.md`
- Tables: none. Contract: none

## Follow-up (not this PR)

- **Settings on web** (new row): `/settings` with Business profile (name, phone, address, time
  zone through `getBusinessDetails` / `updateBusinessDetails`, design 08 states), default split
  (`setBusinessSplit`) and job types (`listJobTypes`, `addJobType`, `editJobType`,
  `archiveJobType`, design 08 Job types card and settings "Job types & prices"). It needs
  `defaultTechPercent` in the `getBusinessDetails` answer: no route reads the default today
