# Shape: web Calendar to v4 (B504)

Source, approved by Edan on 2026-12-23: `../2026-12-23-0651-calendar-customers/` ("Web calendar").
Pictures: `design/v4/calendar-customers/web-calendar-day.png` (405:6555) and `web-calendar-week.png`
(405:6825). No new route, contract, table or permission: B502 gave the calendar its fields.

## The page

1. **Header**: "Calendar", then "5 jobs today. 1 needs a tech, 1 is late." or "15 jobs this week. 2 need a tech."
2. **Toolbar**: arrows around the day ("Tuesday, December 22") or week ("December 21 to 27"), Today or
   This week, and the Day / Week switch. It stays while the calendar loads or fails
3. **Day**: Needs a tech, then a column per tech. **Week**: Needs a tech, then a row per tech, Monday
   first, and under it what each dot means
4. A click on a job opens it in the side panel, through the jobs door (`useJobPanel`, `JobPanel`, `LateAssigns`)

## Reads

| What               | From                                                 | When                                     |
| ------------------ | ---------------------------------------------------- | ---------------------------------------- |
| Jobs and techs     | `getCalendar` with `includeCanceled`                 | every 15 s, as today                     |
| Free and busy      | `getBoard.techs`                                     | Day, only when the shown day is today    |
| The open job's row | `searchJobsTable` from the job's start, for a second | a click: the panel needs a `JobListItem` |

All sit under the `["jobs", ...]` key, so an action in the panel reads them again at once.

## What a Day block says

| Job                     | Status line                                      | Button               |
| ----------------------- | ------------------------------------------------ | -------------------- |
| No tech, starts today   | orange dot, "In 50 min"                          | Assign tech          |
| No tech, any other time | "Needs a tech"                                   | Assign tech          |
| Accepted                | "Accepted, 5:15 PM"                              | Move                 |
| On the way, Arrived     | the word                                         | Move                 |
| Late                    | the word, then "40 min late, was 1:30 PM" in red | Call Carlos and Move |
| Done, Canceled          | the word, gray block                             | none                 |

Urgent and "Offered to 2 techs" stay as notes. Late is `lateNote` from `@jovi/shared` (B482): before the
start a long drive says "On the way for 25 min", never late.

## Decisions (Autopilot default, Edan can change)

- **Move stays**: a click used to open the Move drawer and the panel has no move. So an accepted, on the way
  or arrived block (Day and Week) has a small Move icon button, "Move Omar Haddad to another tech"
- **A late job can be moved too**: the picture shows only Call. Its press used to open Move and the panel has
  none, so the icon stays beside the status
- **An accepted job of an hour or less** says "Accepted" with no time: beside the title there is no room, and
  the hours at the start say it
- **Move's icon** is the person one the apps already have. In Week a card with "late" has it beside the name
- **Assign and Move keep their drawer** (`AssignDrawer`, Tech busy, the dashed preview). Today uses the same one
  and B470 moves both to the side panel. Assign tech opens it; from the panel, Who can take it assigns too
- **Busy until** is the start plus the length of the tech's job now, as the panel's Who can take it says it.
  Past that, or with the job not on this day: "busy now". Off: "not taking jobs"
- **Short blocks grow**: a block is never lower than its words, and what it would cover goes beside it. Each lane
  keeps 240 px, so the grid scrolls sideways before a word is cut
- **Canceled** jobs are in the counts, as in the picture. One with no tech sits in Needs a tech in gray,
  but is not said to need a tech
- **No price on blocks** (B264 had one): the picture has none, the panel says it
- **No tech filter in Week**: a row per tech replaces it. "This week" and "Today" are off when already there
- **No name** (none saved, or no `customer.view`): the job type is the title
- **Empty day or week** offers New job (with `job.create`); another week also offers This week

## Not here: New job from an empty slot

The approved shape says a click on an empty slot "still" starts a New job there. The web never had it: only
the phone does (B137), and `2026-12-14-2350-web-calendar` left it out. The shell's New job drawer takes a
customer but no time or tech, so it needs `features/new-job`, `features/shell` and `features/ui`: its own item.

## Look

Apps can't use classes, so new parts go in `packages/ui/src/web/`, each with a story: the grid, the block, the
week table, the date stepper and the dot legend. `PageHeader`, `Segmented`, `Button`, `ButtonLink`, `Badge`,
`Avatar`, `EmptyState` and `Drawer` as they are.

## Touches

`apps/web/src/features/calendar`, `apps/web/src/i18n/en.ts`, `apps/web/test`, `apps/web/AGENTS.md`,
`packages/ui/src/web`, `packages/ui/visual`, `packages/ui/AGENTS.md`,
`apps/web/src/features/jobs` (its door gives the shared words), `apps/web/src/features/new-job` (one query key). No tables.
PR 819 also changes `calendar.ts` and `AssignDrawer`: the one that merges second takes the other in.
