# @jovi/ui

Shared React Native components for the Jovi design system. It re-exports the design tokens
from `@jovi/shared`.

## Phone door `@jovi/ui` (`src/`, B349)

- Classes through Uniwind (free) and the v4 theme: `src/styles.css`, exported as `@jovi/ui/styles.css`,
  is the one stylesheet the app imports. It scans `src` without `web/`, tests and stories, so a class
  in the app does nothing (lint error there). `apps/mobile/metro.config.js` points at it
- `src/uniwind-types.d.ts` gives React Native's components `className`. Metro and Storybook rewrite
  it: commit it, never edit it (left out of Biome)
- Colors follow the look and the background (B674, `src/look.ts`): styles are `const useStyles = themed((colors) => ({...}))`, one color
  is `useColors()`, both by the names of `@jovi/tokens`; `colors.legacy.x` is v3 until B355; `colors.stage` is what is dark in both looks
  (a toast, the page behind a photo). A color read outside a hook stays light in Dark: lint error. Classes follow by themselves.
  Only `features/appearance` calls `showLook`
- `haptic(kind)` (`success`, `warning`, `error`, `tick`): never throws or waits, silent in a build
  without the native module
- `src/motion/spring.ts`: the one spring, `useSpringValue(start)` and `springTo(value, to)` (jumps under reduced motion)
- `src/motion/use-press-scale.ts`: 97% while pressed, 100% under reduced motion (one listener for the
  app). `style` goes on an `Animated.View`, the handlers on the `Pressable`. React Native's own
  `Animated`: nothing behind the door may import Reanimated (`door.test.ts`)
- Storybook: `uniwind/vite` in `main.ts`, `.storybook/phone.css` also scans `src/foundations`. Story
  classes elsewhere make no CSS. `preview.tsx` loads the phone's stylesheet before the web's: after
  it, the phone's `px-4` beats the web's `@min-[400px]:px-6`
- The packages here and in `apps/mobile` have the same exact versions (`scripts/phone-ui-packages.test.mjs`)

## Phone building blocks (B350, Figma 287:36, `design/v4/ux-review/phone-*.png`)

The web's names, variants and sizes, React Native's events. Native props pass through, `style` for
layout only, no `className` (`src/native-props.ts`).

| Name          | Props                                                                                                                                                                                                                            |
| ------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Button`      | `variant`, `size` sm 36 \| md 40 \| xl 48 (default xl), `icon?`, `loading?`, `loadingLabel?`, `children` (a string)                                                                                                              |
| `Badge`       | `tone`, `hollow?` (a ring: On the way), `children` (a string)                                                                                                                                                                    |
| `Input`       | `label`, `hideLabel?`, `icon?`, `hint?`, `hintEnd?`, `error?`, `labelEnd?`, `end?`, `ltr?`, `disabled?`, `TextInput`                                                                                                             |
| `Checkbox`    | `label`, `hideLabel?`, `checked?`, `defaultChecked?`, `onCheckedChange?`, `disabled?`, `indeterminate?`                                                                                                                          |
| `Avatar`      | `name`, `size` sm 24 \| md 32 \| lg 40. Same initials and tint as the web (a test compares them)                                                                                                                                 |
| `Segmented`   | `label`, `field?` (label shown over it), `options`, `value?` (`null`: none), `defaultValue?`, `onValueChange?`, `disabled?`; large text wraps in a `field`; plays the `tick` haptic                                              |
| `Card`        | `View` props; radius 24, padding 20                                                                                                                                                                                              |
| `GroupCard`   | `title?`, `line?` (under it), `count?` or `amount?` (at the end of the band), `action?` (`hasBoxedAction` for a secondary one), `children` (`ListRow`s, not in one fragment), `note?`                                            |
| `ProgressBar` | `label` (read aloud), `value`, `max`, `steps?` (one piece each); shows no text (B330)                                                                                                                                            |
| `StepRow`     | `number`, `title`, `done?`, `label?` (read aloud), `end?` (Start; then the row is no button), `onPress?` (B330)                                                                                                                  |
| `ListRow`     | `title`, `line?`, `tone?` neutral \| warning \| error, `icon?`, `avatar?`, `date?` (a small calendar page), `amount?`, `value?` (what a setting is now, gray), `end?`, `onPress?`, `disabled?`, `picked?` (a radio with a check) |

`PageSection` (B354): `title`, `children`: gray words over a card. `CardPart` (B354): `title?` (the first one's), `isFirst`,
`isLast`, `children` (one row): a row of a card as its own item of a `FlatList`, with no gap between them. Use it for a list of pages.

`DisclosureRow` (B328, both doors): `question`, `answer`; a `GroupCard` row that opens its answer under it.
The line of a field being typed in is always thin: 1 px of `border-border-focus`, never `border-2` or `border-border-brand`. On the web it is the class `typing-box` (a box) or `typing-row` (a row of a card) in `src/web/styles.css`.
`PlainInput` (B1001): the one `TextInput` all fields are made of. Text size without a line height, in `style` and in `className`.
`FormScroll` (B1001): `children`, `footer?` (the button, with its own color), `bottomInset`, `scrollRef?`. Every page with a form
scrolls in it (`SheetPage`, `FormPage` and the app's `EditPage` do); no `KeyboardAvoidingView` around what scrolls.
`Input` with `multiline` is 96 high and starts at the top (the web has `Textarea`: `label`, `hint?`, `error?`).

Form pages (B450, `design/v4/login/phone-*.png`):

| Name            | Props                                                                                                                                                                |
| --------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `StartPage`     | `picture` (silent, in the middle), `logo`, `line`: while the app opens (B541)                                                                                        |
| `AmountInput`   | `label`, `value` (with its `$`), `onChangeText`, `placeholder`, `disabled?`: the big amount of Close the job (B353)                                                  |
| `CountRow`      | `title`, `line`, `count`, `disabled?`, `onLess`, `onMore`, `onRemove`, `words`: one part of Close the job (B353)                                                     |
| `MoneyLines`    | `lines` (`{ key, label, amount, look? }`), `note?`: amounts with their words; `positive` for money to the reader (B353), `quiet` for parts of a total (B485)         |
| `DonePage`      | `picture` (silent), `title`, `subtitle?`, `children`, `footer`, `topInset?`, `bottomInset`: something is done, e.g. a closed job (B543)                              |
| `FramePlayer`   | `still`, `sheet`, `columns`, `rows`, `order`, `framesPerSecond`, `size`: a short movement from one picture; only `still` with reduced motion (B543)                  |
| `EmptyState`    | `picture` (silent), `title`, `body?`, `children` (the one Button): a page with nothing to show (B541)                                                                |
| `PeekOver`      | `source`, `size`, `top`, `edge`, `children` (a card), as on the web; the app uses it through `MascotPeek` (B540)                                                     |
| `WelcomePage`   | `logo`, `picture` (silent, 6:5, shrinks to the room over the sheet), `title`, `subtitle`, `children` (buttons), `note?`, `insets?`                                   |
| `FormPage`      | `logo`, `title`, `subtitle?`, `subtitleEnd?`, `onBack`, `backLabel`, `children`, `insets?`                                                                           |
| `PasswordInput` | `Input` props, `showLabel`, `hideLabel`, `sending?`; hides when sent                                                                                                 |
| `PhoneInput`    | `Input` props; `onChangeText` gets a US number as 718-555-0142 while it is typed (B621). `countries` (words): a country code with its list. Every phone field is one |
| `CodeBoxes`     | `digits`, `onChange`, `hasError`, `editable`, `accessibilityLabel`                                                                                                   |
| `TextLink`      | `children` (a string), `tone?` danger, `Pressable` props; 44 high with negative margins, so it fits on a label row                                                   |
| `FormNote`      | `tone?` error, `align?` center, `announce?` (reads a neutral line out: "Sent"), `children` (a string)                                                                |
| `Logo`          | `label`, `mark` (picture), `collapsed?` (icon only), `size?`                                                                                                         |

The app's shell (B351, `design/v4/ux-review/phone-*.png`):

| Name      | Props                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| --------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `TabBar`  | `items` `{id, label, icon, count?: {value, words}}[]` (a `CountBadge` on the icon, `words` read aloud, B823), `active`, `onSelect(id)` (the open tab too), `action?` `{label, icon, onPress}` (round button), `bottomInset`                                                                                                                                                                                                                                                                               |
| `TabPage` | `background?` `{picture, top}` (fills the screen, the page moves over it), `title`, `shortTitle?` (the small bar's name once the title is gone), `subtitle?`, `over?` (a small line above the title: the date), `back?` `{label, onPress}` (above the title), `steps?` `{label, value, max}` (a flow's bar), `start?` (logo), `end?` (a button), `topInset`, `children` (or `({title, onScroll})` for a list that scrolls itself); `back` with `start` (an avatar): a person's page, `subtitle` beside it |

`PictureChoices` (B675, `design/v4/backgrounds/phone-appearance.png`), the web's twin: `label`, `choices` `{value, label, picture}[]`,
`picked`, `onPick`. `PagePicture` `look` (`device`: half and half), `background`, `scene?`: a small page in those colors. `TopFade`
`from`, `to?` (none: clear), `height`: a color that runs into another. Words with no card on a background: `useWordsBack`.

`SheetPage` (B377, `phone-assign-tech.png`): `title`, `titleEnd?` (a short state), `action?` `{label, onPress, disabled?}`
(blue words across from the title), `subtitle?`, `lead?` (a sentence), `children`, `note?`, `footer?` (stays under what
scrolls and over the keyboard, B379; the title stays too, and a drag closes the keyboard, B640), `bottomInset`. The inside of a route that opens as a sheet; it scrolls by itself.

A form (B379, `phone-new-job.png`): `ChoiceChips` `label`, `choices`, `picked`, `onPick`, `error?`, `disabled?`, `more?`
`{label, onMore}` (a last chip that brings the rest); `MoreRow` `open`, `onOpenChange`, `label`, `title`, `hideLabel`,
`children` (the web's `DrawerMore`: a part under a link).

`FilterChips` (B505, `phone-jobs.png`): `label`, `chips` `{id, label, on}[]`, `onPress(id)`. One row that scrolls sideways,
to narrow a list; `ChoiceChips` is a form field. It goes 16 past its place on both sides, so chips run off the page's edge:
its parent needs 16 of side padding and must not clip. A chip with `removeLabel` has an x and takes a pick off (B1002). `RangeFields` (B1002): `label`, `words`
`{from, to, any}`, `from`, `to`, `inputMode`, `error?`, `onChange`, `onDone`: two boxes for the ends of a range. `ListRow` `isSet` makes `value` blue.

A page about one thing (B378, `phone-tech-job.png`):

| Name         | Props                                                                                                                                                                          |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `DetailPage` | `title`, `onBack`, `backLabel`, `children` (scrolls, over the keyboard), `footer?` (fixed; none, no bar), `insets`                                                             |
| `HeadCard`   | `steps?` `{label, names, current}` (from 1; `label` is read aloud), `title`, `line?`, `place?` `{street, city?}`, `end?` (e.g. a badge), `actions?` `{label, icon, onPress}[]` |
| `InfoRow`    | `icon?`, `label`, `value`: a `GroupCard` row to read; `CopyRow` (`spoken`, `onPress`, `done`) copies it                                                                        |

`PressArea` (`Pressable` props, `style` for the look): what is tapped but is no Button or ListRow. It dims while pressed. A plain
`Pressable` that draws something and shows no press fails `scripts/press-look.test.mjs`; a shade behind a sheet may stay one.

`useRoomy()` (`src/use-roomy.ts`) is false when large text would cut words side by side: stack them then.

Invites (B480, `design/v4/invite-tech/phone-*.png`): `NoteBox` (`title`, `children`: words to look at before a press) and
`ShareChoices` (`label?`, `follow`, `custom`, `onPick`, `onStep`, `disabled?`: two radio cards, − and + beside the radio, never in it:
VoiceOver reads a radio as one thing).

Insights (B462, `design/v4/insights/phone-*.png`), the web's names where it has one. A `size` is 0 to 1, a `title` is the
value in words, read aloud. The app words and sizes everything:

| Name            | Props                                                                                                              |
| --------------- | ------------------------------------------------------------------------------------------------------------------ |
| `ChartCard`     | `title`, `topic?`, `line?`, `tint?` (the page's one blue card), `amount?` (false: its title is a sentence)         |
| `RunningChart`  | `days`, `lines` `{id, label, look, points}[]`, `marks?`: along the bottom of the tinted card                       |
| `BarList`       | `rows` `{id, label, value, line?, size?, isGray?, count?, lineEnd?, mark?}[]`, `top?` (the full blue one, or some) |
| `ColumnChart`   | `columns` `{id, label, title, top, value?, bars}[]`, `legend?`, `isStacked?`; large text: a list                   |
| `HeatGrid`      | `columns`, `rows` `{label, cells: {size, title}[]}[]`: one stop per row read aloud; `HeatLegend` `from`, `to`      |
| `OutlineChart`  | `look` bars, line: what a card will hold; hidden from screen readers                                               |
| `StatStrip`     | `items` `{label, value, line?}[]`, two by two                                                                      |
| `DateStepper`   | `title`, `back`, `forward` `{label, onPress?}` (none: the arrow is off)                                            |
| `MonthGrid`     | `weekdays`, `startsOn`, `days` `{day, amount, title, size, isToday?, onPress?}[]`, `top?`; narrow: a list          |
| `CompareTable`  | `columns`, `rows` `{id, label, line, cells}[]`; three names, long names or narrow: a list under each row           |
| `NumberColumns` | `columns` `{id, name, tone?, amount, lines}[]`: a big number per name; never a total                               |

`useWide()` (`src/use-wide.ts`) asks more room than `useRoomy()`: false at 320 wide too.

- Large text: `useWindowDimensions().fontScale` decides when a row folds (`ListRow`, `Segmented field`). On the web it is
  always 1, so a story can't show it

`TabBar` floats over the page: what scrolls under it ends with `tabBarRoom(bottomInset)` free. Its height is fixed, so its
words grow only to 1.2.

A list that never had any (B561, `design/v4/empty-states`), inside its `GroupCard`: `EmptyRow` (`title`, `body?`, `icon?` plus,
`tone?` next or done (a green check's look), one `Button`), then `OutlineRows` (`rows?` 3, `avatar?`, `picture?` with `words?` over the faded rows). `EmptyState` is for a page
with no frame to keep (no internet).

`LoadingRows` (B821: `rows?` 2, `shape?` button or avatar): the same card while its first read is on its way. Silent, so the
page wraps its cards in one `accessible` View with the loading words.

- `useAnnounce(line)` (`src/use-announce.ts`): `aria-live` is silent on an iPhone, so an error calls it too
- `LegacyButton` is the v3 button of today's screens. B351-B354 move them, B355 deletes it
- The target is a real 44 pt box (`min-h-11`) around the look, not `hitSlop`. Heights are `min-h-*`
- `Animated.View` takes only `style`: Uniwind gives it classes on the web, not on the phone
- An `Image` sizes both ways, from a box that has its shape (`PeekOver`). A phone starts from the file's own height,
  which wins over `aspectRatio`; Storybook has no such height, so its picture looks right (B640)
- Shadows are `style` (`src/shadows.ts`). A state's class replaces the resting one, never follows it
- `scripts/phone-ui-metro.test.mjs` compiles every class of these files for iOS and Android
- A new component that wraps a plain text child goes in Biome's `noReactNativeRawText` `skip` list

## The Servlex look (B895, B896, `design/v4/servlex-look`)

Both doors, the same names where both have it. A `color` is a `StepColor` (`STEP_LOOK` of `@jovi/shared`), never a hex. The app words everything.

| Name                         | Props                                                                                                                                                                                                                                                                                                         |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `DayCard`                    | `progress` `{label, done, all}`, `title`, `line?`, `action?` `{label, spoken?, onPress}`, web: `numbers?`. The blue card: **only on Today**                                                                                                                                                                   |
| `LogoPanel`                  | Web: `title`, `body`: the whole logo on the day's blue, beside a form with no log in yet (B917)                                                                                                                                                                                                               |
| `LogoLine`                   | `done`, `all`, `size`: the logo as progress, white on blue, silent. Its path and length are in `src/icons/logo-line.ts`                                                                                                                                                                                       |
| `StepLine`                   | `label` (all that is read), `steps` `{label, color, time?}[]`, `passed`: a job's steps, the next one is the dot                                                                                                                                                                                               |
| `StepTiles` (phone)          | `label`, `tiles` `{id, label, count, spoken, icon, color, on?}[]`, `onPress(id)`: also a filter. The web's is `StepBar` (`parts`, `isDone?`)                                                                                                                                                                  |
| `DayGrid` (phone)            | `label`, `hours` (its words), `now`, `columns` `{id, name, color?, under?, jobs, onPressAt?}[]`, `before?`, `after?`: one day as hours with a column for each tech; it is the page's scroll view, the names stay, more columns go to the side. All times are minutes from the first hour                      |
| `DayNumbers` (phone)         | `items` `{label, value, isTheirs?}[]`                                                                                                                                                                                                                                                                         |
| `StepGroup` (phone)          | `title?`, `color?`, `end?`, `more?`, children `JobRow`s. The web has `StepTitle` over its own rows                                                                                                                                                                                                            |
| `JobRow` (phone)             | `title`, `mark?` ("You"), `line?`, `end?` `{top?, under?, underColor?}` or `action?`, `onPress?`, `swipe?` `{id, label, icon, onPress}[]`, `forward?` (the one next step, with its `color`; all the way does it), `isPeeking?`, `onSwiped?`. A screen reader has every swipe as an action                     |
| `SwipeHint` (phone)          | `words`, `done` `{label, onPress}`: once, under the first group that can be swiped                                                                                                                                                                                                                            |
| `OfferRail` (phone)          | `title`, `place(number, count)`, `cards` `RailCard[]` (`title`, `line?`, `amount?`, `note?`, `no`, `yes`, `taken?`, `onHold?`): the jobs a tech can take, side by side; none: nothing                                                                                                                         |
| `ActionTiles` (phone)        | `actions` `{label, icon, onPress}[]`: Directions, Call, Message, Photos on the page's color                                                                                                                                                                                                                   |
| `FactRows` (phone)           | `rows` `{key, label, value, isTotal?, action?, copy?}[]`: a name in gray, what it is at the end, a blue word that changes it (`action` `{label, spoken, onPress}`) or a press that copies                                                                                                                     |
| `HistoryLine` (phone)        | `events` `{key, title, time, color}[]`, newest first                                                                                                                                                                                                                                                          |
| `NewGroups` (phone)          | Around a page of this look: a `Card` and a `GroupCard` inside have the title over a plain card (`titleStep?` gives it a step's color). So today's cards are not written twice; goes with B920                                                                                                                 |
| `StepCell`, `TechCell` (web) | A solid cell with its word; who has the job, with the list of who can take it (`choices`, `note?` while it loads, `several?` to ask more than one)                                                                                                                                                            |
| `StepWord` (web)             | A step in words of its color, where a solid cell is too much (Team, a customer's jobs: `DrawerOpenRow step`). `DrawerSection titleStep` colors a title                                                                                                                                                        |
| `JobLine` (web)              | One job of the day on one line, on two with little room (its box needs `container-type: inline-size`): `time`, `title`, `mark?`, `line?`, `who?`, `price?`, `cell?`, `onOpen?`, `isMoving?`, and `li` props for the drag                                                                                      |
| `JobListLine` (web)          | One job of the whole list (Jobs, B910), on one line from 840 px of its box, else on two or three: `time`, `title`, `line?`, `who?`, `step`, `price?`, `paid?`, `isOpen?`, `isMoving?`, `onOpen`. `JobListHead` (`labels`, seven) names the columns while it is one line                                       |
| `WeekStrip` (web)            | Seven days, one picked, each with how full it is (Calendar, B932): `days` (`weekday`, `date`, `words?`, `tone`), `value`, `onValueChange`. A dot for the words under 600 px. `CalendarDay`, `CalendarWeek`, `CalendarList` and `TechBoard` draw a job solid when it has a `step` (`isPlain` for the new look) |
| `FilterPills` (web)          | What a list shows, one pick, solid blue: `label`, `options`, `value` (null: none says it), `onValueChange`                                                                                                                                                                                                    |
| `DayHours` (web)             | One person's day by the hour: `label`, `fromHour`, `hours`, `nowMinute`, `jobs` (`lane` for two at the same time, `onOpen`), `spots` (free hours, a press starts a job)                                                                                                                                       |
| `TeamDay` (web)              | One person's day beside the jobs: `name`, `line`, `bars`, `now`, `isOver?`, and `div` props for the drop                                                                                                                                                                                                      |
| `Drawer isGrouped` (web)     | The side panel of this look: gray cards in place of lines (`useIsGrouped`). `tabs` `{label, items {value, label, content}[], value, onValueChange}` stand under `children`, which every tab sees; a part not shown keeps what was typed. An action can be a link (`href`, `icon`)                             |
| `Drawer isCentered` (web)    | The same panel in the middle of the window (New job, B908), as wide as what is in it; `footerStart` is a quiet way out. `FormSides` puts `side` beside its children, `FormCard` and `FormCardRow` say what is picked, `ChoiceChips aside` stands by the label                                                 |
| `FindField` (web)            | One search with its list under it (B908): `items` `{id, title, line?, icon?}`, `onPick`, `note?`. The typed part is blue, arrows and Enter pick, Escape closes only the list. The caller finds, it only shows                                                                                                 |
| `FindBox` (web)              | Find over any page (B911): `groups` `{id, label, items, note?}[]`, an item as in `FindField` plus `end`, `endLine`. The first row is marked, `isBusy` makes Enter wait, `keys` says what the keys do. `NavButton` is the sidebar's line that opens it                                                         |
| `TeamHours` (web)            | The team's day, a column per person: a name is a checkbox, a free spot a button, the job being made a solid block                                                                                                                                                                                             |
| In that panel (web)          | `DrawerSection isBare` (no card: it has its own look), `DrawerFacts` rows with `end` and `isTotal`, `DrawerPerson avatarName`, `DrawerHistory` `events` (the phone's `HistoryLine`), `ClosedCard` `title`, `line`, `notes?` (blue: the person's own closed job)                                               |

- The web's cards and tables take the look themselves (B913): `flat:` classes work on its page with no drawing behind (`FLAT` a gray
  group, `FLAT_PAGE` a table on the page, `ROW_HOVER`, in `layer.ts`), `look:` on every background. A new card part needs
  them too (`flat-look.test.tsx`); a card with inline style reads `--card-fill` and `--card-line` (`apps/web` `ui.css`)
- On a page of this look: `Segmented isRound` (the parts of the page), `PageFooter isFloating` (one button over what scrolls),
  `TabPage backEnd` (across from the way back) and `isSubtitleLate` (red), `ListRow tone="good"` (green)
- React Native draws no `pathLength`: a line that fills needs its real length (`strokeDasharray`)
- A story that turns the phone to Dark calls `showLook`, and sets `Appearance.setColorScheme` first: react-native-web has none

## Web door `@jovi/ui/web` (`src/web/`, ADR 0022, B341)

- The owner web's UI: Tailwind v4 + shadcn on Base UI (+ TanStack Table, Lucide later), restyled
  to v4. `src/web/index.ts` is the door; `styles.css` is the one stylesheet the web imports
  (`@jovi/tokens/theme.css`, no preflight, scans only `src/web`). `cn` joins classes and knows
  the v4 text and radius names (a new name in `theme.css` fails `cn.test.ts` until `cn` knows it)
- No screen breakpoints in the theme (`sm:`, `md:` make no CSS): a card that must fold when narrow is
  a container (`@container`, `@min-[400px]:px-6`), so the open sidebar counts too (B346)
- Never import React Native, Expo or the native components here (`pnpm boundaries`), and the
  native side never imports `src/web`
- shadcn CLI: run it in `packages/ui` (`components.json`: `base-vega`, RTL, Lucide, no CSS
  variables written). It writes `@/web/...` imports: make them relative before commit (the
  web's Vite does not know `@/`; `door.test.ts` fails on them), and swap stock colors for v4
  semantic classes (`bg-bg-surface`, `text-text-primary`)
- `pnpm --filter @jovi/ui test` runs the web door's vitest tests and the phone `Icon` test, which
  renders through react-native-web (`vitest.config.ts` aliases `react-native` and picks `.web.js`)

## Web primitives (B342, Figma 287:36)

Same names on the phone (B350, above). Each takes its native element's props too, plus
`className` (merged with `cn`, a later class wins). Base UI only where it brings keys and aria.

| Name          | Props                                                                                                                                                                                        |
| ------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Button`      | `variant` primary \| secondary \| tertiary \| destructive \| quietDestructive, `size` sm 36 \| md 40 \| xl 48, `icon?`, `loading?`, `loadingLabel?`                                          |
| `Badge`       | `tone` success \| warning \| error \| info \| neutral, `children` (dot + gray text, no fill)                                                                                                 |
| `Input`       | `label` (required), `hideLabel?`, `icon?`, `size` md 40 \| lg 48, `hint?`, `error?`, `labelEnd?`, `start?` ("$"), `end?`, `align?` end (money), `errorPath?`                                 |
| `Checkbox`    | `label` (required), `hideLabel?`, `checked?`, `defaultChecked?`, `onCheckedChange?`, `disabled?`, `indeterminate?`, `hint?`                                                                  |
| `ContextMenu` | `label`, `items` (as Menu, `isApart?`), `onAsk(pressed)`: the menu of the right button over a list. Never the only way to do something                                                       |
| `ChosenBar`   | `count`, `label`, `actions` (`label`, `icon?`, `items?` or `onPress?`), `clear`: what can be done with the chosen lines of a list                                                            |
| `Avatar`      | `name` (required, read aloud, gives initials and tint), `size` sm 24 \| md 32 \| lg 40                                                                                                       |
| `Segmented`   | `label` (required, names the group), `options` `{value, label}[]`, `value?` (`null`: none), `defaultValue?`, `onValueChange?`, `field?` (in a form: label shown, full width on a gray track) |
| `Card`        | `div` props; white, 1 px line, radius 12, padding 16                                                                                                                                         |

- In the new look (B928) a secondary `Button` is gray with no line, and white inside a `Dialog`, which is gray with white groups
- `Button` looks (blue since 2026-12-27, phone and web): primary is blue, one per page plus one per
  open panel, gray while off; secondary white with a gray line (label 500), tertiary blue words with
  no fill, destructive red, `quietDestructive` red words with no fill. `loading` + `loadingLabel`
  ("Closing") while it works. Hover and press fill with `bg/selected` (primary darker blue); press scales to 97% on `PRESS_SPRING` (`layer.ts`)
- No preflight: each primitive sets its own `m-0`, `box-border`, `font-sans`, border reset
- The theme starts from `--*: initial`, so stock Tailwind scales are gone: `font-semibold`,
  `shadow-sm` make no CSS. Use `font-[600]` or a token, and look at the screenshot
- Checkbox is a native `<button>` with a sibling `<label for>`: an enclosing label made Base UI
  toggle twice. Space toggles it, Enter does not (ARIA)
- Keys (Tab, Space, arrows) need a real browser, not happy-dom: `visual/keys.spec.ts` runs on
  the Storybook build in the `visual` job; a test title starting `web-` puts it on `desktop`
- Stories: `src/web/<Name>.stories.tsx`, title `Web/<Name>`; Storybook adds `@tailwindcss/vite`
  and `preview.tsx` loads `styles.css`. Playwright runs `web-*` stories on the `desktop` project,
  the phone stories on `iphone`

- `PhoneInput` (B621): `Input` props with `value` and `onValueChange`; writes a US number as 718-555-0142 while it is typed. `countries` `{label}` puts the country's code before the number (invite, Create account). Every phone field of the web is one
- `DatePicker` (B625): `label`, `value` ("yyyy-mm-dd" or ""), `onValueChange`, `placeholder`, `today`, `min?`, `words` `{earlier, later, today}`, `name?`, `hint?`, `error?`: the field opens a month
- `Select` (B380): `label`, `options` `{value, label, group?}[]` (`group`: options under one heading), `hint?`, `error?`, native `select` props; the Input's look
- `ChoiceChips` (B380): the phone's props (`label`, `choices`, `picked`, `onPick`: `null` when the picked one is
  pressed again, `error?`, `disabled?`) and `more?` `{label, onMore}`, a last chip that brings the rest
- `PickCard` (B859): `title`, `aside?` (what the choice does), `isAsideWarning?`, `choices` (stand alone, under the rows), `onChoose`,
  `children`: `PickRows` (`rows` `{id, title, line?, tone?, icon?, checked}[]`, several at once; `checked` null: words only),
  `PickScroll` (a long list), `PickPart` (anything else). `MatchList` (`label`, `items`, `onPick`, `more?`): what fits a typed text
- `errorPath` on a field puts the request's field name on its error line (`data-error`)

## Web form page (B449, `design/v4/login`)

| Name            | Props                                                                                                                                                                                                                             |
| --------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `FormPage`      | `logo`, `title`, `subtitle?`, `children`, `aside?` (seen from 900 px), `smallPicture?` (beside the logo under 900 px), `foot?`. Lays out any `<form>` inside                                                                      |
| `ScenePanel`    | `title` (stays on one line), `children` (one wide image, shrinks to the room left): the picture beside log in (B545)                                                                                                              |
| `PreviewPanel`  | `title`, `children`: the warm panel with a headline over a picture                                                                                                                                                                |
| `PeekOver`      | `src`, `size`, `top`, `edge`, `children` (a card): a picture looking over the card's top edge. Apps use it through `MascotPeek` (B540)                                                                                            |
| `PhoneFrame`    | `children`: a phone drawn on it, for a screen made of parts (B322)                                                                                                                                                                |
| `StepPage`      | One step of a setup (B322): `logo`, `step?`, `stepCount?`, `stepLabel?` (all three, or none: no bars), `title`, `subtitle?`, `actions`, `corner?`, `aside?` (a picture: hidden from screen readers, not in the page under 900 px) |
| `ChoiceTiles`   | Radio tiles: `label`, `choices` (`value`, `label`, `icon?`, `line?`), `picked`, `onPick`, `error?`. A press on the picked one keeps it                                                                                            |
| `PasswordInput` | `Input` props, `showLabel`, `hideLabel`                                                                                                                                                                                           |
| `CodeInput`     | `label`, `length`, `value`, `onChange(typed)`, `error?`, `disabled?`, `autoFocus?`                                                                                                                                                |
| `TextLink`      | `href` (a link, `render?` as `NavItem`) or `onClick` (a button), `align?`, `icon?`                                                                                                                                                |
| `FormNote`      | `tone?` error (read out at once), `align?`, `children`                                                                                                                                                                            |

- `PictureChoices` (B672): radio pictures with a name under each: `label`, `choices` (`value`, `label`, `picture`: hidden from
  screen readers), `picked`, `onPick`
- `NoticePanel` holds the bell's `NoticeRow`s; in the new look `NoticeGroup` (`title`) groups them by time and
  a row's `mark` (`icon`, step `color`) says its kind, its new dot at the end
- `NoticePage` (`note?`, `children`) with `NoticeCard` (`title`, `heading?` page \| section, `mark?`,
  `body?`, `steps?`, `wideHint?`, `children` buttons): a page opened from a link, no log in (B478)
- `TextPage` (`logo`, `title`, `note?`, `children`, `foot?`): a long text, 680 px wide at most; lays out the h2,
  p, ul, strong and links inside (B325)
- `Input`'s `labelEnd` comes after the field in the page, so Tab goes from the name to the password

## Web composites (B343, design v4 Jobs 303:1709)

Built on B342 primitives, Base UI (Dialog, AlertDialog, Menu, Toast) and TanStack Table v9
(`@tanstack/react-table`, `useTable` with `tableFeatures`). Text props only: callers pass every
string, `packages/ui` never calls `t()`.

| Name            | Props                                                                                                                                                                                                                                                                                                                                                                                            |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `DataTable`     | `label`, `columns` `{id, header, cell(row), align?, width?, minWidth?, besideNeeds?, sort?}[]` (`sort` `{by: down \| up \| null, onSort}` makes the head a button, B1002), `rowId`, `rows` or `groups` (below), `selection?` `{selectAllLabel, rowLabel, selected?, onSelectedChange?}`, `totals?`, `rowOpen?`, `rowAction?`, `card?`, `header?`, `empty?`, `outline?`, `emptyPicture?`          |
| `DataTableText` | `top`, `bottom?`, `tone?` error \| warning (colors the last line), `muted?` (grays `top`): the two-line cell                                                                                                                                                                                                                                                                                     |
| `Dialog`        | `title`, `description?`, `icon?`, `iconTone?` neutral \| danger, `role?` dialog \| alertdialog, `open?`, `defaultOpen?`, `onOpenChange?`, `trigger?`, `returnTo?`, `children`, `footer?`                                                                                                                                                                                                         |
| `Drawer`        | `title`, `eyebrow?`, `back?` `{label, onBack, disabled?, here?}` (`here`: a trail, "Peter Lang / Job #1005"), `facts?`, `links?`, `closeLabel`, `modal?` true, `subject?`, `startAt?`, `returnTo?`, `main?`, `actions?` `{label, onSelect, destructive?, disabled?}`, `moreLabel?`, `footer?`, `open?`, `defaultOpen?`, `onOpenChange?`, `trigger?`, `children`, `footerNote?` (before `footer`) |
| `Menu`          | `label` (names the icon button), `items` `{label, onSelect?, href? (a link in a new tab), icon?, destructive?, disabled?, checked?}[]` (`checked`: one choice of a set, `menuitemradio`), `icon?` (`more`), `trigger?`, `defaultOpen?`, `open?`, `onOpenChange?`, `align?` start \| end (default)                                                                                                |
| `ToastProvider` | `label` (names the live region), `closeLabel`, `timeout?` 5000; any child calls `useToast().show({title, description?, tone?, action?})`: the id for `close(id)`; `action` `{label, onPress}`                                                                                                                                                                                                    |
| `EmptyState`    | `title`, `body?`, `icon?`, `picture?` (a big image in the icon's place, with bigger words: B545), `object?` (the address of a 3D picture, new look only: B919), `children` (the action buttons)                                                                                                                                                                                                  |

- `EmptyNote` (B558): `icon`, `title`, `body`: a slim line over a page that keeps its frame with nothing in it yet.
  `EmptyState` is for a page with no frame to keep, and for "no match" inside a `DataTable`
- A list that never had any (B559) shows an `EmptyRow` (`title`, `body?`, `icon?` plus, `tone?` next or done, one button as
  `children`) where its first row will be, then `OutlineRows` (`rows?` 3) or a day's `HourLines` (`hours`). In a `DataTable`:
  `empty={<EmptyRow/>}` and `outline` (a column's `outline` is its shape: lines, line, person), `emptyPicture` `{picture, words}`
  over the faded rows; `next` is the same row after the few that are there (Team). In a `GroupCard`: `empty`. A `ChartCard` with nothing to show yet draws
  `OutlineChart` (`look` bars, grid, line), and `ProgressBar` with `steps` one piece per job to go. Outlines are still and hidden from screen readers: loading is `Skeleton`
- Dark (B672): `dark:` follows `data-look` on `<html>`, not the computer, and stops inside `data-look="light"`. A shadow or veil made of
  `text/primary` turns white in Dark: give it a `dark:` look (`layer.test.ts` fails without one)
- Floating layers share `layer.ts` (`FLOAT_SHADOW` from the ink token, `SCRIM`, `ICON_BUTTON`);
  the Button's shadows and press spring live there too
- The card clips with `overflow-clip` (round corners). The table sits in its own `overflow-auto`
  box: it scrolls sideways on narrow windows, and the sticky header sticks inside that box, so
  give the card a height (`className="max-h-..."`) when the header must stay in view
- `DataTable` shows rows one of three ways, kept apart by types (B372): `rows` + page props
  (`pageLabel`, `previousLabel`, `nextLabel`, `pageSize?` 10, `page?` + `pageCount?` +
  `onPageChange?` for API pages, from 1); `rows` + `loadMore?` / `footerNote?` (every row, no
  pages); `groups` `{id, title, total?, note?, action?, more?, rows}[]` (`action`: a button for the whole group, shown with no rows too; `more`: under its rows) + `loadMore?` / `footerNote?`. Both stay under `empty`,
  and so do the pages from page 2 on (Previous is the way back)
- `DataTable` rows: `rowOpen` `{label(row), onOpen(row), canOpen?(row), openId?, beside?}` opens on a click anywhere but a
  control, and gives each row one real button (seen only as a focus ring); `canOpen` false: that row only shows. `rowAction`
  `{columnLabel, forRow(row)}` returns `{label, name, onSelect, busy?}`, `{label, name, href}` (a
  real link, `tel:` too) or `null`. A click on a row puts the focus on its open button first, so a
  drawer gives it back there
- `DataTableText` keeps each line on one line, cut with "…". Give its column a `width` (and a
  `minWidth` it may shrink to), else a long text widens the column instead
- Under 900 px of window (not of card) `card(row)` `{start, end?, note?, status?}` replaces the
  table and `totals.short` replaces `totals.items`. No `card`, or `selection`: the table stays.
  A story tagged `small-screen` is screenshotted at 390 px
- With a row open (`openId`) in a looking `Drawer` (`beside: true`, from 1200 px), a column shows only in a table as wide
  as its `besideNeeds` (`medium` 560 px, `wide` 860 px), the row action only from 860 px: no side scroll
- Table files: `use-data-table.ts` (TanStack), `DataTableGrid` (table), `DataTableCards`,
  `DataTableParts` (shared by both), `data-table-types.ts`
- Memoize `rows` or `groups` (`useMemo`): a new array each render rebuilds every row. A later `pageSize`
  applies at once (only the page index is state)
- `Drawer` is the one side panel (B374, design/v4/side-panel), 560 px, the whole screen under 600 px.
  `modal` (typing) is always dimmed and only its buttons and Escape close it. `modal={false}` (looking)
  sits beside the page from 1200 px: a region with no focus trap, and the page keeps room with
  `className={DRAWER_ROOM}`. `subject` is what it shows (a job's id): a new one takes the focus in. `startAt` / `returnTo` give another element for the focus on opening / closing (B475).
  Under 600 px `actions` go in a menu behind `moreLabel`. Taken away while open, it leaves the focus
  to what replaced it. A `Dialog` over it whose opener goes away gives the focus to the panel: `returnTo={openDrawer}`, or with no panel open to the title: `pageHeading`
- A Drawer's body is `DrawerSection` (title, aside), `DrawerFields` (a form's fields), `DrawerFacts` (`copy?`: a button that copies the value, B789), `DrawerPeople` / `DrawerPerson`,
  `DrawerLines` (`size` lg: the split), `DrawerRow` (icon, title, line, end), `DrawerAmount`, `DrawerNote`, `DrawerPhoto`,
  `DrawerStats` (numbers side by side) and `DrawerOpenRow` (a job in a `DrawerPeople` list, one button, B469) and `DrawerActions` (ways to go on: icon, words, chevron, each a button or a link, `newTab`, B479) (all in `DrawerParts.tsx`, `DrawerNote` in its own file): the app can't
  style with classes, so a new look goes there
- A typing Drawer's body is `DrawerFields` with `DrawerPair` (two fields in a line), `DrawerField` (a label
  over a line, while its field can't show), `DrawerMore` (a part under a link, moves the focus) and `DrawerPicks`
  (people: a list, or one to pick with `onPick`), all in `DrawerForm.tsx` (B380)
- Every open Base UI dialog hears Escape. `Drawer` ignores one pressed inside another modal
- `use-media.ts` `useMedia(query)` for what classes alone can't do (another role, a menu)
- A `Menu` item gives the focus back to the button before its action, so a dialog it opens keeps it
- Dialog's card is `max-h-full overflow-y-auto`: on short or zoomed windows it scrolls and the
  footer buttons stay reachable. `useToast().show` is the same function every render
- Base UI's Dialog popup sets no `aria-modal`; Dialog and a dimmed Drawer add `aria-modal="true"`
- Focus trap, Escape, focus back and menu arrows are checked in `visual/keys.spec.ts`

## Web shell pieces (B344, design v4 303:1709)

Text props only, as the composites. The app can't style with classes (`styles.css` scans only
`src/web`), so the shell's layout lives here.

| Name          | Props                                                                                                                                                                                                                                                                                                         |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `NavItem`     | `label`, `icon`, `href`, `active?`, `collapsed?`, `render?` (router link element: gets href, class, aria)                                                                                                                                                                                                     |
| `ButtonLink`  | `href`, `variant`, `size`, `icon?` as `Button`, `children`, `render?` as `NavItem`; for a place to go or `tel:` (B346)                                                                                                                                                                                        |
| `StatStrip`   | `items` `{label, value, line?, bars?}[]`, `divided?` (lines between them, B465): numbers in one card (B346), `bars` `{size, title, top?}[]` the months behind it, `title` read aloud (B460)                                                                                                                   |
| `ProgressBar` | `label` (read aloud), `value`, `max`; shows no text (B330)                                                                                                                                                                                                                                                    |
| `StepTile`    | An `<li>`: `icon`, `mark` ("Step 3"), `title`, `line`, `done?`, `href?` + `render?` or `onOpen?` (the whole tile opens), `action?` (the next step's button) (B330)                                                                                                                                            |
| `FilterChips` | `note?` ("Showing 8 of 128 jobs"), `chips` `{id, label, removeLabel, onRemove}[]`, `clear?` `{label, onClear}` (B345)                                                                                                                                                                                         |
| `GroupCard`   | `title`, `line?` (under it), `titleStep?` (a step's color) and `total?` beside it (new look), `action?`, `children` (`ListRow`s), `note?` (calm line under the rows or in their place) (B346)                                                                                                                 |
| `ListRow`     | `title`, `line?`, `tone?` neutral \| warning, `time?`, `bar?` (Badge tone), `avatar?` (name), `end?`, `amount?` (null keeps the column), `amountTone?` good \| bad, `onOpen?` (the title is a button over the whole row, `end` buttons stay above it, B623), `isOpen?` (what it opens shows beside it) (B346) |
| `Sidebar`     | `label` (names the `<nav>`), `collapsed?` (264 or 72 wide), `top?`, `children` (items), `bottom?`                                                                                                                                                                                                             |
| `SidebarCard` | `name` (avatar sm), `detail?`, `trailing?`, `collapsed?`, `bordered?` (card, radius 12)                                                                                                                                                                                                                       |
| `Logo`        | `label` ("Servlex", read once), `mark` (icon), `collapsed?` (icon only, the word stays for screen readers)                                                                                                                                                                                                    |
| `PageHeader`  | `title` (`<h1>` heading-1), `eyebrow?` (the way back, above), `avatar?` (a name: a page about one person), `badge?`, `subtitle?`, `actions?` (row at the end); 32 px under it                                                                                                                                 |

- A done `StepTile` is one line under 600 px. `FilterChips` with nothing to show draws nothing. A search
  `Input` (`type="search"`) is a pill. `Segmented` stays on one line and scrolls sideways
- `Textarea` (B334): `label`, `hint?`, `error?`, `textarea` props; the Input's look and rules
- `LineItems` (B334, estimates and invoices): `label`, `labels` `{item, quantity, price, total}`, `rows`
  `{id, item, quantity, price, total, remove?}[]` (a cell is text or an `Input`), `add?`, `totals`
  `{label, value, strong?}[]`, `note?`, `plain?` (no box: it is on a card already, B336). Under 560 px of card a line folds into a block
- Charts (B440, B460): `ChartCard` `title`, `topic?` (small line above, then the title is bigger),
  `line?`, `action?`, `tint?` (the page's one blue card), `note?`, `noteAction?`, `children` (its
  `ChartCardHead` is also a `DataTable`'s `header`). `size` is always 0 to 1, `render` is the
  router's link, `name` hides the words in a link, so `ChartLink` reads the value too
  (`aria-describedby`)
  - `BarList` `rows` `{id, label, line?, lineWords?, value, size?, href?, name?}[]`,
    `top?` (the row in full blue; else none), `lineBelow?`; a row's `tone?` is a square before its label, for the
    rows of a `SplitBar` with `hideWords` or a `SquareRow` `tones` (one square per thing counted) above them (B463)
  - `PersonList` `rows` `{id, name, line, end?}[]`: people in a card, with a Call at the end (B465); in a `GroupCard` use `ListRow`
  - `ColumnChart` `columns` `{id, label, title, top, parts, tip?, href?, name?}[]`, `scale` (`[]`: none; stacked from `parts`; a plain
    column with a `tip` is a Tab stop); a part's `number?` is drawn in it when it fits, so say it in `title` and `tip`; `ChartLegend` `items` `{label, tone}[]`
  - `RunningChart` (in a tinted card) `days`, `lines` `{id, label, look, points}[]`, `marks?`,
    `dayLabel?`; `HeatGrid` `columns`, `rows`, with `HeatLegend`; `SplitBar` `parts`;
    `RankTable` `columns`, `rows`, `nameOnTop?` (three long numbers: under the name on a phone) (cells can be `marked`: the best one; nothing in a cell may be
    `relative`, or it takes the row link's clicks)
  - `PeriodPicker` `label`, `value`, `items`, `back`, `forward`: a `Menu` between two arrows
  - Colors are `chart/*` tokens: the one bar that matters `chart/kept`, the rest `chart/light`,
    techs' pay striped, parts gray, money that waits too long `chart/late`. Only charts use them; a meaning is never by color alone
- Calendar (B504): `CalendarDay` `label`, `fromHour`, `hours`, `now?`, `columns` `{id, name, line, isPerson, blocks, slots?, preview?}[]`;
  it scrolls in its own box (the page must not) and opens 2 hours before `now`, once per `label`;
  a block is `{id, startMinute, minutes, title, line, status, look, late?, note?, button?, move?, onOpen, lane}`. Each line of a
  block has a fixed height (`PART` in `CalendarBlock.tsx`): change it with the classes. `calendarBlockMinutes(block)` is how long it looks,
  for the lanes; up to 60 minutes (`isShortCalendarBlock`) the status is beside the title. `CalendarWeek` `label`, `days`, `rows`: a table of cards.
  `slots` `{startMinute, minutes, onPick}` (B536) are free spans under the blocks, for the mouse only: the page needs a button for the same
  The title is the block's button and covers it; other buttons sit over it
  - `DateStepper` `title`, `back`, `forward` (`PeriodStep`); `DotLegend` `items` `{words, tone, hollow?}[]`
- `TabBar` (B950): `label`, `children` (`TabBarLink`, `TabBarButton`), `action?` (the round button): the bar at the foot of a phone's
  window. The page keeps `TAB_BAR_ROOM` free at its end
- `NavSheet` (B415): `label`, `trigger`, `children` (an open `Sidebar`), `open?`, `defaultOpen?`, `onOpenChange?`:
  the sidebar over the page on a phone. `PageHeader` puts its actions under the title below 600 px, or beside it with `isOneRow` (one short button);
  `corner` (the bell) stays beside the title
- `Sidebar` is `h-screen max-h-full`: in a story give the parent a height, else it is cut off

## Icons (B340)

- One name map, `src/icons/names.ts` (plain TypeScript, the only folder both doors import): name
  -> Lucide file, plus `mirror` for icons that turn in right-to-left. `Icon` has the same names
  and props (`name`, `size` 20, `color`) on `@jovi/ui` (`lucide-react-native`) and
  `@jovi/ui/web` (`lucide-react`)
- New name: one line in `names.ts` and one import in each `Icon.tsx`, from the icon's own file
  (`lucide-react/icons/<file>`, the canonical file, not an alias). Never the package root:
  Metro does not tree-shake. `names.test.ts` checks both doors and builds the web one
- Trade and job type icons (B471) are in `src/icons/job-type-names.ts`. The phone's `Icon` draws them too; the web
  has `JobTypeIcon` (same props) for them. Import it only from pages that load on demand: `Icon` is in the
  web's first load
- Storybook aliases `@react-native/assets-registry/registry` (imported by react-native-svg's web
  build, gone in RN 0.88) to react-native-web's registry (`.storybook/main.ts`)

- Names match the Figma library "Components · Jovi design system" exactly
- Tokens live in `packages/shared/src/tokens.ts` (ADR 0016); `src/tokens.ts` only re-exports
  them, so components keep `../tokens`. Never add a value here
- Every component gets a story next to it (`<Name>.stories.tsx`) with `parameters.design` set to
  its Figma node, and its Figma picture is in `design/components/`
- `pnpm storybook` to look at it; `pnpm build-storybook && pnpm test:visual` screenshots every
  story and compares it to `visual/__screenshots__` (CI job `visual`). Change a baseline only for
  an intended visual change: `pnpm test:visual --update-snapshots=all -g "<story id>"` (without `=all` a change under
  the 1% limit keeps the old picture), look at the new picture, and say so in the PR. A new
  baseline made locally can fail CI on text anti-aliasing (run it with the Chromium of this Playwright version:
  `PLAYWRIGHT_BROWSERS_PATH=/tmp/pw pnpm exec playwright install chromium-headless-shell`), else take `*-actual.png` from the failed
  run's `visual-report` artifact (`gh api .../actions/artifacts/<id>/zip`) as the baseline
  In a cloud session with no browser download: `PLAYWRIGHT_CHROMIUM_PATH` to the headless shell in `/opt/pw-browsers`; `*-small-screen`
  stories differ there by 2% with no change, so leave their baselines
- One component per file, exported through `src/index.ts`
- Standards: `@agent-os/standards/mobile/components.md`, `@agent-os/standards/mobile/ui-and-design.md`
