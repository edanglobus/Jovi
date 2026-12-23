# Shape: web Customers and Team in the v4 look (B348, part 1)

Sources, approved by Edan on 2026-12-22: the pages behind the panels in
`design/v4/side-panel/web-customer.png` (387:6005), `web-team-member.png` (387:6611) and
`design/v4/invite-tech/web-invite-ready.png` (392:7329), and the table rules in
`../2026-12-22-0100-ui-shift-v4/shape.md`. `../2026-12-23-0040-web-customer-tech-panel` and
`../2026-12-23-0045-web-invite-form-panel` left these tables, "Owes you", the Team search and the
header line to B348. No new route, contract, table or permission.

## Two parts

- **Part 1 (this PR)**: Customers and Team
- **Part 2 (new backlog row)**: what is left of Settings, and the shared old pieces. Business, Job
  types, My account and Help are already built from `@jovi/ui/web`. Left: the inline styled tabs and
  the subtitle in `SettingsHeader` (the picture has none), the old `ErrorState`, `LoadingState`,
  `Banner`, `ShareChoices` and `PercentStepper` of `features/ui` (every page uses them), and the
  failed log out card (`AuthCard`, `authStyles`)

## Customers

1. **Header**: "Customers", "Everyone you have worked for."
2. **Search**: `Input` `type="search"`, as on Jobs. The rules of today stay (250 ms, POST body)
3. **Table** (`DataTable`, `rows` + `loadMore`):

| Column   | Says                                                                   |
| -------- | ---------------------------------------------------------------------- |
| Customer | name over last address. No name: the phone. No address: one line       |
| Last job | "Today" (business time zone) or "Dec 19", over the job type. None: "—" |
| Jobs     | `pastJobCount`                                                         |
| Spent    | `spentCents`, at the end                                               |

Footer: "25 of 412 customers" and "Show more customers". Under 900 px a card: Customer, Spent, then
"Dec 19 · Lockout · 6 jobs" ("6 jobs" alone with no last job).

## Team

1. **Header**: "Team", "Who works with you and what they earn.", Invite a tech (`Button`, plus)
2. **Search**: "Search name or phone", worked out in the page from the lists already read
3. **Waiting to join**: `WaitingTable` as it is
4. **Members** (`DataTable`), in the API's order:

| Column   | Says                                                                                                                                                      |
| -------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Name     | name over phone. No name: the phone once. Those who manage: role before the phone, "Owner · (347) 555-0101"                                               |
| Share    | "40%", "35% · default", "—" for those who manage, as today                                                                                                |
| Status   | "Active", or gray "Disabled", as today                                                                                                                    |
| Owes you | the tech owes: "$412.45". The business owes: "$50.00" over "You owe". Settled or left out: "$0.00". Those who manage: "—", unless `listBalances` has them |

Footer: "3 techs" (those who don't manage); while searching "1 of 3 techs". No tech and no invite:
today's line about the first tech. Under 900 px a card: Name, Owes you, "35% · default", Status.

5. **Past members** (`DataTable`, title and line in `header`): Person, Left, What stays, Erase data as
   the row's button. Under 900 px a card with the same facts and button
6. **Confirms** (Turn off, Erase): `Dialog` of `@jovi/ui/web`, `alertdialog`, the safe button first
   (secondary), then destructive, as `CancelDialog` in `InviteDrawer`. No `OverPanel`

**Owes you** reads `listBalances` (`readBalances`) once for the page, only with `balance.view_all`;
without it there is no column and no ask. `useBalance` in the panel uses the same query key (without
the tech), so the row and the panel never say two amounts. It fails on its own: the team still shows.

## Shared parts

- `packages/ui` `DataTable`: `rowOpen.canOpen?(row)`. False: no open button, no click, no pointer, in the
  table and the cards. Left out: every row opens, as today
- `features/ui`: `Table`, `PagingFooter`, `SearchBox`, `tableCard` and `[data-phone-rows]` in `ui.css` lose
  their last user: delete them with their own tests. `Pill`, `Dialog`, `OverPanel`, `Button` and
  `EmptyState` stay for other pages; Customers and Team no longer import them
- Drop the words of `en.ts` nobody uses any more

## Decided by autopilot (small, easy to change)

- **Show more customers** in place of the two arrows: the picture has no arrows, and
  `../2026-12-22-2000-data-table-groups/shape.md` names this for cursor lists in B348. An open customer
  stays open while more load. Reading again reads every page held; a customer shows once
- A row with no name shows the phone, because the Phone column is gone in the picture. The panel's title
  stays "No name"
- **Role** and **Takes jobs** columns go, as in the picture. The role stays: in the panel, and in the row of
  those who manage. The picture has only techs; owner rows stay, read only, as today
- The picture has 35% alone; "· default" stays, so nothing said today is lost
- "You owe" under the amount: the picture shows only techs who owe
- Balances that can't load: "—" in the cells, "Balances couldn't load" in the footer with Try again
- Team search looks at name, phone and email, in the waiting, member and past lists. A list with no match
  is not drawn. It is page state only, never in the URL
- "Erased" is no longer repeated in the last column: What stays already says "9 jobs · erased Nov 1"
- `ErrorState`, `LoadingState` and `Banner` stay the shared ones, as on Jobs and Calendar, until part 2

## Not in the approved web designs

Edit a customer on the web: `editCustomer` (B503) exists, no approved web picture shows it. Out of scope.

## Existing tests that change

Only looks and these lines. Everything else in these files must pass unchanged.

| File                                                                    | What changes                                                                                     |
| ----------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| `customers/pages/customers-page.test.tsx`                               | Row words, no name, one line cut (by class and `title`), the total moves from subtitle to footer |
| `customers/pages/customers-page.dom.test.tsx`                           | Paging: arrows become Show more; "on page 2" is "after more were loaded"; how a row is found     |
| other `customers/*.dom.test.tsx`                                        | Only how a row is found (its open button)                                                        |
| `team/team.test.ts`, `team/pages/team-page.dom.test.tsx`                | Header words, role, Takes jobs, status look, the owner's second line                             |
| `team/components/MemberDrawer.dom.test.tsx`, `PastMembers.dom.test.tsx` | How a row and a confirm are found, "Erased"                                                      |
| `team/tech-panel.dom.test.tsx`, `tech-job.dom.test.tsx`                 | How a row is found; how many times `listBalances` is asked                                       |
| `ui/components.test.tsx`, `ui/phone.dom.test.tsx`                       | The parts for `Table` go with it                                                                 |

## Touches

`apps/web/src/features/customers`, `apps/web/src/features/team`, `apps/web/src/features/ui`,
`apps/web/src/i18n/en.ts`, `apps/web/test`, `apps/web/AGENTS.md`, `packages/ui/src/web` (`DataTable*`),
`packages/ui/AGENTS.md`. No DB tables. Not `features/jobs`, `calendar` or `new-job`.
