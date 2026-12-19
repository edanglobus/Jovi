# Shape: "Removed person" on money and job rows (B283)

Source: `agent-os/specs/2026-12-19-2300-tech-deletion-request` (B232) Out of scope line "Apps show
'Removed person' for a null tech name on money rows (balances, ledger lines, settlements,
reports): words through t(), no new design; today they show their own fallback", its shape
section "Money and 'Removed person'", and the glossary row "Removed person" (`techName: null`).

## Problem

Since B232 the API answers no name for a person erased in a business (`identity.member_name`
is null for an erased member, a deleted user, or one with no membership row). The rows keep the
tech id. Each screen shows its own fallback today: "Former tech", "A tech", "No technician
assigned", "No tech yet", or drops the name. The glossary word is "Removed person".

## The rule

A row says "Removed person" only when it **has the person's id** and the name is null. When
the id is null ("no tech yet", "no person"), the screen keeps its own words. Fields with no id
where null can mean either are left alone (see Out of scope).

## One helper per app (screens stay thin)

- Phone: `personName(name: string | null): string` in `apps/mobile/src/i18n/index.ts`, next to
  `errorMessage`: the name, else `t("person.removed")`. Not in the `shell` door: that door loads
  React Native components, and money and settle-ups logic must stay loadable in vitest
- Web: the same `personName` in `apps/web/src/i18n/index.ts`
- One key per app: `"person.removed": "Removed person"` in each `en.ts`. The old fallback keys
  `money.owner.formerTech` (phone), `money.formerTech` and `insights.formerTech` (web) go
- Not in `@jovi/shared`: words live in each app's i18n; a shared `name ?? word` adds nothing
- A caller with a nullable id writes `row.techId ? personName(row.techName) : <its own words>`

## Places and what they show today

| App   | Place (file)                                                                                                 | Field (id)                                     | Today                     |
| ----- | ------------------------------------------------------------------------------------------------------------ | ---------------------------------------------- | ------------------------- |
| Phone | Money owner balances, card words, Tech balance (`money/owner-balances.ts`, `settle.ts`, `TechBalanceScreen`) | `Balance.techName` (`techId`)                  | "Former tech"             |
| Phone | Settle-ups list, filter chips, one settle-up, export (`settle-ups/settle-ups.ts`)                            | `SettleUp.techName`, `techs[].name` (`techId`) | "Former tech"             |
| Phone | One settle-up eyebrow (`settle-ups.ts` `settleUpHeader`)                                                     | `closedByName` (`settleUp.closedBy`)           | "Closed {day}"            |
| Phone | Board in-progress line and job actions (`board/board.ts`, `cancel.ts`)                                       | `BoardJob.techName` (`techId`)                 | "A tech" / no tech        |
| Phone | History rows (`history/history.ts`)                                                                          | `JobListItem.techName` (`techId`)              | name dropped              |
| Phone | Customer card job line (`customers/customers.ts`)                                                            | `JobListItem.techName` (`techId`)              | line with no tech         |
| Phone | Search rows, hidden customer (`search/search.ts`)                                                            | `JobListItem.techName` (`techId`)              | nothing                   |
| Web   | Money cards, tech rows, drawer, history, settle (`money/money.ts`, `settle.ts`, `TechDrawer`, `money-page`)  | `Balance.techName`, settlement rows (`techId`) | "Former tech"             |
| Web   | Questions line and drawer (`money/questions.ts`)                                                             | `FixRequest.techName` (`techId`)               | "Former tech"             |
| Web   | Insights tech pay (`insights/tech-pay.ts`)                                                                   | `TechPayLine.name` (`techId`)                  | "Former tech"             |
| API   | Tech pay sheet (`analytics/application/export-tech-pay.ts`)                                                  | `TechPayLine.name` (`techId`)                  | "Former tech"             |
| Web   | Insights top tech, by tech rows, drill links (`breakdowns.ts`, `drill-links.ts`)                             | `name` (`techId` set)                          | "Former tech"             |
| Web   | Jobs table and job drawer Tech (`jobs/JobsTable`, `JobDrawer`)                                               | `JobListItem.techName` (`techId`)              | "No technician assigned"  |
| Web   | Job drawer Money card "{name} gets", "Closed ... by {name}" (`jobs/correction.ts`)                           | `JobListItem.techName` (`techId`)              | "Tech gets", "Closed ..." |
| Web   | Customer drawer job rows (`customers/customers.ts`)                                                          | `JobListItem.techName` (`techId`)              | "No technician"           |
| Web   | Dashboard Team jobs today (`dashboard/TeamJobsTable`)                                                        | `BoardJob.techName` (`techId`)                 | "No tech yet"             |

Avatar initials keep today's fallback (phone settle-ups "?"; web insights takes the first
letter of the shown name). No new design: the words replace the old fallback in place.

API: one word in the downloaded tech pay sheet (`analytics/application/export-tech-pay.ts`,
"Former tech" to "Removed person"). No contract, database or design change.

## Out of scope

- **No id beside the name**: job timeline `byName` ("no person or not a member now"), given-back
  `techName` (B115), open offers (only techs who can still accept). Null there can mean "no
  person"; telling them apart needs a contract change (own row if wanted)
- **"No tech yet" fields**: `jobPercentPreview.techName` ("null: no tech yet"), calendar techs
  (current members only)
- **Correction words** that address the tech ("Dani sees this reason", "Adds a correction line
  to Dani's balance"): their no-name words stay, a removed person sees nothing
- **Cancel words** (`jobs/cancel.ts`, phone `board/cancel.ts` told line): an erased person's open
  jobs go back to new (B232), so a removed person never holds an open job
