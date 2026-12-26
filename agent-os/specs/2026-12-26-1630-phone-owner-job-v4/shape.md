# Shape: owner job, its edit page and three sheets, and Help in v4 (B643)

Part 3 of B354 (list in `2026-12-24-0642-phone-last-screens-v4/shape.md`, #901). **The look only**: what each page reads, sends,
opens and may do stays, and so does every word. No API, contract, table, permission or `en.ts` change. No v4 picture draws the
owner job pages, so they are built from the v4 parts the way the job page (`design/v4/ux-review/phone-tech-job.png`), edit pages
(#901) and sheets (`phone-assign-tech.png`) are. Help has one (`design/v4/v0-release/phone-help.png`) and already looks like it.

## What moves

After this item no file in `features/owner-job` and `features/help` uses the old kit (`LegacyButton`, `StateCard`, `Notice`,
`TextField`, `colors`, `textStyles`, and the v3 `space` and `radius`).

| File                  | Now                             | v4                                                                                                                                                                                                                                                       |
| --------------------- | ------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `OwnerJobScreen`      | own page, head, rows            | `TabPage`: back "Jobs", title the job type, `subtitle` the header ("#1042 · Today 2:10 PM"). In the scroll: customer and added lines (`FormNote`), the given-back `Card`, a `GroupCard` of `ListRow`s, Estimate and Invoice cards, then the buttons      |
| its rows              | `Row`                           | deleted. Status, tax, tech share: `title` and `line`; price: the hint is the `line`, the money the `amount`. Only the tech share row has `onPress`, and only when it `opens`                                                                             |
| its buttons           | `LegacyButton`                  | `Button`: Assign `primary`; Close job `primary` once Arrived, else `secondary`; Edit job `secondary`                                                                                                                                                     |
| its states            | `StateCard`                     | `TabPage` with the card's title as its title, `ReadNote` for body and button; no body: the title alone                                                                                                                                                   |
| `OwnerJobEditScreen`  | own page, Save after the fields | the shell's `EditPage`: back "Cancel", title "Edit job", `why` the header, `problem` the save's message, `save`. The job type is a `GroupCard` with one `ListRow`, its problem a red `FormNote`. States: the same page without `save`, `ReadNote` inside |
| `JobTypeSheet`        | own sheet, own radio rows       | `BottomSheet` (below), a `radiogroup` with a `GroupCard` of `ListRow`s with `picked`; `ReadNote` for the states; Cancel `tertiary`                                                                                                                       |
| `TechShareSheet`      | own sheet, own money card       | `BottomSheet`, `ShareChoices` as today, `MoneyLines` in a `Card` (first line `quiet`), the outcome a `FormNote` that is read out, Save share `primary`                                                                                                   |
| `OwnerJobCloseScreen` | `SheetPage` with `StateCard`    | `SheetPage` with `ReadNote`                                                                                                                                                                                                                              |
| `HelpScreen`          | v3 colors, own section titles   | the same header (as in the picture), v4 tokens; `PageSection` for Common questions and About; the version is the row's `value`                                                                                                                           |
| `ContactCard`         | v3 colors                       | v4 tokens, nothing else                                                                                                                                                                                                                                  |

`JobExtras`, `EstimateCard`, `InvoiceCard`, `CustomFieldInput` and `LengthChips` are drawn from v4 parts already: no change.

## Shared parts

- Nothing new in `@jovi/ui` or `features/shell`: `EditPage` and `ReadNote` are out of the shell's door. `ReadNote` gets one stop for its two lines and reads both out: a neutral `FormNote` waits its turn on an iPhone (`useAnnounce`), so it does not cut off the first
- `owner-job/components/BottomSheet.tsx` (new, small): the frame both sheets copy today: `Modal`, the shade that closes, 85% at most,
  title, line, scroll. It stays in this feature; B645 may move it up when it does the other sheets
- `owner-job/components/JobStateNote.tsx` (new, small): `ReadNote` with the words of `ownerJobStateCard`, for the edit page, the job type sheet and the close page
- `ownerJobStateCard` keeps its shape (`owner-job.test.ts`, `edit-job` and the sheets read it): `tone` "danger" is `isError`

## Traps for the builder

- Keep the order of checks in `OwnerJobScreen`: done and shut redirects, `sheet` "left" never does (B584), a refusal hides the job
  and shuts the sheet (B535)
- `TabPage` and `EditPage` add the safe area at the top: drop `SafeAreaView`, or it counts twice. `TabPage` gives none at the
  bottom: the scroll needs it, and so does `BottomSheet`
- `TabPage`'s back says "Jobs" once; today the arrow and the words both do
- The given-back card keeps `<Icon name="undo">` in the warning color (B271): `ListRow` draws every icon gray, so it is a `Card` with
  its own row, and it is not an alert
- `Overlap` and `JobTypeSheet` are `Modal`s: put them beside `EditPage`, not among its fields, or its `gap` leaves holes
- `EditPage` is off while saving only by the button's `loading`; Cancel stays as it is
- `help-row.test.ts` and `help.test.ts` read Help's files: `t("common.back")`, `router.back()`, `<DisclosureRow` and
  `<FormNote announce>{feedback.sent}` stay

## Existing tests that change

Only `give-back-icon.test.ts`: the color's name in the banner (`colors.warning` to the v4 warning token). Stand-ins for new parts
may be added to a test's mocks. No expectation of what a page shows or does changes.

## Size

Base = the PR's merge base, exported with CI's flags (`--clear --source-maps`). Three style sheets go, `BottomSheet` replaces two
copies: this item must not make iOS or Android bigger, and the limit is not raised. Expected diff: about 500 lines of code and
tests, so one PR.
It grew past 600, mostly tests, and Help stayed in: its part is small and only swaps colors and sizes for tokens, with no change of what it does.
A PR of its own would cost another round for no less risk.

## Defaults (autopilot, small and reversible)

- The header line and the job type change places: the job type is the page's title, "#1042 · Today 2:10 PM" is under it, as on the job page
- Save changes stays at the bottom, over the keyboard, and what went wrong shows over it, as on every v4 edit page. "Cancel" is the way back at the top, with its arrow
- While the job loads or fails, Owner job's title is what it says ("This job couldn't load"): no new word
- Only "failed" is red; loading, canceled and offline are not (offline was amber)
- The soft amber given-back card becomes a plain card with the amber arrow: v4 has no colored cards
- A picked job type has v4's check at the end in place of the filled circle
- Help keeps its small title in the middle and the arrow alone: the picture's "‹ Me" is another word
- Screen reader, the same stops: each row of Owner job is one stop, also when it can't be pressed. `ReadNote`'s two lines are now one stop
  on every page that uses it, as the old state card was
- Screen reader, read out now (it was silent before): what a job, the job types or the close page says while it loads, failed or is offline;
  what went wrong with Save changes, the job type and Save share. On Owner job the state's title is the page's heading and only
  the line under it is read out. The given-back card stays silent
- Each amount of the Tech share sheet is one stop with its words; before, words and amount were two

## Not here

- Offer page and the rest of `tech-job` (B642); money pages and past job (B644); `JobTypeShareSheet`, `SettleUpDaySheet` and the
  other sheets (B645); deleting the old kit (B355); dark colors (B674)
- `features/picker-field` still draws with v3 colors and is on no part's list; new job and time off use it too. It goes with the
  leftovers of B645
