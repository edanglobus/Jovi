# Shape: Web erase a removed tech (B282)

## Scope

The owner erases a turned off tech's personal data from the web Team page's member drawer, when
the tech asked to be deleted. Sources: B232 (`../2026-12-19-2300-tech-deletion-request/`, Edan's
#228 answer: a tech's deletion request goes through the owner), its Out of scope line "Owner
button on Team member screen (design needed)", and the approved design
`design/web/new-job-edit-money-fixes-erase-and-setup-web/` (approved 2026-12-20): Team / Member
drawer / Erase `222:11754` ("Shows only after the tech is turned off. Owner only.") and Team /
Erase / Confirm `222:11965` ("POST /v1/members/erase after this confirm").

Web only. No API, contract or database change: `eraseMember` is served (B232, B284).

## Route used (no change)

| Route                           | Use                                                                                                 |
| ------------------------------- | --------------------------------------------------------------------------------------------------- |
| `POST /v1/members/erase` (B232) | Erase for good: body `{ businessId, userId }`, no Idempotency-Key (a resend answers the same erase) |
| `GET /v1/members` (B114)        | Read again after the erase: removed people are left out, so the row goes                            |

## Who sees it

- The drawer's Erase card shows only when the open member is turned off (`active` false) **and**
  the token's actions for the shown business (`useBusinesses()`, the business the Team page
  shows, the first with `team.manage`) hold `team.erase` (the route's `access`; owners only,
  B232). Turned on: no card (turn off first, as the design). The API decides again

## Erase card (under Access, design 222:11754)

- Title "Erase personal data", sub "For a removed tech who asked to be deleted"
- Body "Erases <name>'s data in your business. Jobs and money stay and show “Removed person”."
  (Edan #517, B306: not the design's "name, phone, email": they stay when the person still
  works for another business)
- Button "Erase <name>'s data" (danger look), off while an action runs

## Confirm (centered `Dialog` `alertdialog`, design 222:11965)

- Title "Erase <name>'s data?", body "This can't be undone. Money lines and past jobs stay, shown
  as “Removed person”."
- Box "What is erased": "Erases <name>'s data in your business" (Edan #517, B306)
- "Keep data" closes it, nothing sent. "Erase for good" (danger) sends `eraseMember` once; a
  second press before the answer sends nothing (busy ref, as B245)
- 200: every `teamKey(businessId)` query reads again; the confirm and drawer close (the person is
  gone from the list)
- Errors stay in the confirm (as turn off): `member_has_started_job` "<name> has a job on the way
  or arrived. Take it back first, then erase.", `protected_member` "This person's data can't be
  erased.", `service_unavailable` the network words, anything else "The data wasn't erased. Try
  again." A 403 or 404 closes the drawer and hides the team until Try again (as every team
  action). An answer for a tech no longer open shows nothing (B258)

## Code (team feature only)

- `member.ts`: erase error text (`eraseErrorText`), `canErase(member, actions)`
- `api.ts`: `eraseData(businessId, userId)` on `eraseMember`
- `hooks/use-member.ts`: action `erase`, `erase` confirm state, `canErase` from the shown
  business's actions (passed in from `use-team.ts`, which already reads `useBusinesses()`)
- `components/MemberDrawer.tsx` (Erase card), new `components/EraseDialog.tsx`
- `src/i18n/en.ts`: `team.erase.*` keys
- No change in `features/ui`, `jobs`, `money`, `dashboard` or `shell`

## Touches

- Folders: `apps/web/src/features/team`, `apps/web/src/i18n`, `apps/web/AGENTS.md` (team line)
- Tables: none (reads and writes through the API only)
