# Shape: tech job page with one next step (B378)

Change 3 of `../2026-12-22-0900-ux-review/` (approved by Edan 2026-12-22). Picture:
`design/v4/ux-review/phone-tech-job.png` (Figma 334:3130). B369 (`../2026-12-23-0005-tech-job-details/`)
built the rows; it left the steps, icons, length, Where card and fixed button to this row.

No API, contract, table or library change: `getJobWork` already answers everything drawn.

## The page, top to bottom

1. **Header**: back, then "#1042"
2. **Head card**: four steps (Accepted, On the way, Arrived, Done), the job type, then
   "Sarah Miller · Today 10:30 AM, about 1 hour", then Directions, Call and Text
3. **Know before you go**: the note, custom fields and price. No value, no row; no rows, no card
4. **Where**: the address
5. Customer canceled and Give job back, as quiet buttons
6. **Fixed at the bottom**: the one main button

| Status     | Steps filled | Main button   | Does                                    |
| ---------- | ------------ | ------------- | --------------------------------------- |
| accepted   | 1            | On my way     | moves the status (location asked first) |
| on_the_way | 2            | I've arrived  | moves the status                        |
| arrived    | 3            | Close the job | opens today's close screen              |

Who sees which button (`jobButtons`), the order of moves, the location views, the saved moves and the reads
don't change. Only the page around them does. A move saved offline still sets the steps and the button.

## Where it lives

- `features/tech-job/job-page.ts` (new, pure): steps, the head line. `job-details.ts`: rows get an icon and lose
  Time, which is in the head line now. `JobScreen` stays thin; `JobHead`, `JobDetails`, `JobWhere` and
  `JobActions` in `components/`
- `packages/ui`, phone door, each with a story and a test:

| Name         | Props                                                                                            |
| ------------ | ------------------------------------------------------------------------------------------------ |
| `DetailPage` | `title`, `onBack`, `backLabel`, `children` (scrolls), `footer?` (fixed), `insets` `{top,bottom}` |
| `HeadCard`   | `steps?` `{label, names, current}`, `title`, `line?`, `actions?` `{label, icon, onPress}[]`      |
| `InfoRow`    | `icon`, `label` (small, gray), `value` (Medium); a `GroupCard` row that opens nothing            |

- Row icons: note `message`, custom field `briefcase`, price `wallet`, address `map`
- One new icon name, `directions` (Lucide `navigation`), for both doors
- Reused as they are: `GroupCard`, `Button`, `Notice` (the saved move), `FormNote`, `smsUrl`, `callUrl`,
  `lengthText`, `statusTexts`. `ListRow`, `SheetPage` and `TabPage` are not touched (#821, #822)

## Decisions (autopilot, small and reversible)

- **The last step says "Done"**, not the picture's "Closed": one word per status (B481, approved a day later)
- **"On my way" and "Close the job"** replace "I'm on my way" and "Close job": the approved words
- **Customer canceled and Give job back stay in sight** at the end of the page, not behind the picture's "…".
  The phone has no shared menu yet, and one for two rarely used links isn't worth it here
- **Text opens the phone's own Messages** with nothing typed. Jovi sends no SMS (B30)
- **"Back"**, not "Today": the page also opens from My schedule and a push. With no screen behind, it opens Today
- **"Note from the office"** stays: the API doesn't say who wrote it
- **Where shows only the address**: there is no separate gate or parking field; that text is in the note
- **Card titles use the gray band** of `GroupCard`, the ux-review rule for groups (Figma 335:3896)
- **Time has no row of its own**: it is in the head line, with its date on another day. No time: only the name
- Messages about a move, a saved close or a link that can't open show over the main button, always in sight
- **The saved move's notice** is at the top of the page, over the steps it changed; it stays until sent
- **The check** is on all three main buttons; the picture shows only "I've arrived"
- **Large text** (`useRoomy` in `packages/ui`): the step words go under the bars and the three links under each other
- Loading, failed, gone, canceled and the location views keep their look (B354)

## Touches

`apps/mobile/src/features/tech-job`, `apps/mobile/src/i18n/en.ts`, `packages/ui/src` (three new components, icon
`directions`, `index.ts`), `packages/ui/visual/__screenshots__` (new ones and the icon names), `packages/ui/AGENTS.md`. Tables: none.
