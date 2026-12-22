# Shape: phone building blocks on v4 (B350)

Backlog row B350. Umbrella spec `2026-12-22-0100-ui-shift-v4` (approved), ADR 0022, B342 and B364 (the same
pieces on the web), B349 (the phone door). Pictures: `design/v4/components.png` (Figma 287:36, Button 287:448)
and `design/v4/ux-review/phone-*.png`; where they differ, the phone pictures win.
**No screen changes its look**: B351-B354 move them.

## What we build

New files in `packages/ui/src/components`, exported from `@jovi/ui`, styled with classes. Names, variants and
sizes are the web's. Events are React Native's (`onPress`, `onChangeText`).

| Name        | Props                                                                                                                 | Look on the phone                                                                                                                                       |
| ----------- | --------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Button`    | `variant`, `size` sm 36 \| md 40 \| xl 48 (**default xl**, the web's is md), `icon?`, `loading?`, `children` (a string) | The web's four looks: white pill with ink border, white with gray line, blue without fill, red                                                         |
| `Badge`     | `tone`, `children` (a string)                                                                                         | 6 pt dot and gray caption, no fill                                                                                                                      |
| `Input`     | `label`, `hideLabel?`, `icon?`, `error?`, `disabled?`                                                                 | 48 high, radius 12, text 16 (web: 40, 8, 14), as `phone-new-job.png`                                                                                    |
| `Checkbox`  | `label`, `hideLabel?`, `checked?`, `defaultChecked?`, `onCheckedChange?`, `disabled?`, `indeterminate?`               | The web's 16 box, label 16; the whole row is the target                                                                                                 |
| `Avatar`    | `name`, `size` sm 24 \| md 32 \| lg 40                                                                                | Same initials and tint for a name as the web                                                                                                            |
| `Segmented` | `label`, `options`, `value?`, `defaultValue?`, `onValueChange?`, `disabled?`                                          | 36 high gray track, equal parts; plays `haptic("tick")` when the pick changes                                                                           |
| `Card`      | `View` props                                                                                                          | White, 1 pt line, `rounded-phone-card` (24), padding 20                                                                                                 |
| `GroupCard` | `title?`, `action?`, `children` (`ListRow`s), `note?`                                                                 | The Card's shape without padding, title on a gray band, a line between rows                                                                             |
| `ListRow`   | `title`, `line?`, `tone?` neutral \| warning \| error, `icon?`, `avatar?`, `amount?`, `end?`, `onPress?`               | The inset list row: title 16/500, line 14, 16 at the sides, at least 44 high; a chevron when it opens something and has no `end`                         |

- `GroupCard` comes along because a `ListRow` alone has no corners and no lines between rows. Both names are the web's (B346)
- `loading` and the row's `icon`, `onPress` and `error` tone are phone extras: 31 of today's buttons show a
  spinner, and moved screens keep their states. `loading` puts the spinner in the icon's place and keeps the label
- Native props pass through, with `style` for layout only. **No `className` prop**: the app may not use one (lint)

## Today's screens: `LegacyButton`

Only `Button` has the name of something old; the other names are new. Today's button keeps its code and becomes
`LegacyButton` (`LegacyButtonProps`, `LegacyButtonSize`, `LegacyButtonVariant`). Its 69 files in `apps/mobile`
change **one import and no JSX**: `import { LegacyButton as Button } from "@jovi/ui"`; `welcome.ts` changes its type.

- Why not `ButtonV4` beside it: moved screens would carry a temporary name, and the umbrella gate asks for the
  web's names. Why not one Button with both prop sets: two looks in one file, and a missed screen goes unnoticed
- Risk is small: the two prop sets don't fit each other, so `typecheck` catches a missed file, and no open feature PR
  names `apps/mobile` (checked today). `StateCard` and `Dialog` keep using the old button
- `TextField`, `ChoiceChips`, `IconButton`, `StateCard`, `Notice`, `ShareChoices`, `Dialog` and `Icon` do not change.
  B351-B354 drop the alias screen by screen, B355 deletes `LegacyButton`
- The old story keeps its title `Components/Button`, so its picture stays. New stories are `Phone/<Name>`

## Press: React Native's `Animated`, not Reanimated

`usePressScale` moves to React Native's own `Animated` with the native driver. One 97% press needs no more, and:

- **Bundle**: Reanimated would take the app to about +24% over the size before B349 (B349's spec). Without it the
  budget is B349's: at most 10% over the size before B349. B349 used 4.8% (iOS 4,650,256 -> 4,872,896 bytes),
  so about 242 KB is left for this row. The build phase measures and puts the number in the PR
- **Cold start** (the umbrella gate): no new package loads at start, no new native module, so **B350 needs no new
  development build**. The real number still waits for a phone (B355)
- **Time**: Reanimated's `duration: 350` is perceptual, really about 1.5 times longer. Now it is 350 ms with the web's
  curve, `Easing.bezier(0.22, 1.3, 0.36, 1)` (`PRESS_SPRING` in `web/layer.ts`)
- **Reduced motion**: stays at 100%, like the web (B349 jumped to 97%). One listener for the whole app, read at
  press time; until the phone has answered, nothing moves

Reanimated, Worklets and the Storybook plugin stay installed and pinned: Expo Router links them, and B351 decides if
its sheets and tab bar need them. The B349 door test (nothing from Reanimated behind `@jovi/ui`) stays.

## Building rules (found while writing this spec)

- **Target is a real 44 pt box, not `hitSlop`**: the outer `Pressable` is at least 44 by 44 and the look sits inside
  (sm 36, md 40, Segmented 36). So a small button takes 44 of layout height, and a browser can measure it
- **Order inside**: `Pressable` > `Animated.View` (only `style`) > `View` with classes. Uniwind gives React Native's
  `Animated.View` classes on the web, not on the phone: Storybook would look right and the phone would not
- **Shadows go in `style`** (`boxShadow` from the ink token plus alpha). A `shadow-[…color-mix(…)]` class like the
  web's compiles to broken text on the phone (tried in Uniwind's Metro transformer)
- **A later class wins** on the phone, by its place in the string: `font-[600]` goes after `text-body`. A class with
  no rule is ignored without a word, so a test compiles every class these files use
- Text does not inherit on the phone: each `Text` sets `font-sans`, size and color
- Heights are `min-h-*`, never fixed, so large system text grows the control instead of cutting it
- Use `role` and `aria-*` props; React Native and react-native-web both read them
- Placeholder is `text/quaternary` (AA on white). The web's `text/placeholder` is about 2.7:1, below AA
- A `ListRow` with `onPress` and an `end` button: the two are siblings, else VoiceOver can't reach the button

## Decisions on what B349 left

- `cn` stays in the web door. Phone pieces take no `className`, so there is nothing to merge, and tailwind-merge
  stays out of the app. `@rn-primitives/*` is not needed: `Pressable` with `role` covers these pieces
- `initials` and the tint rule are written again in the phone `Avatar`: `src/web` is in open PR 686, and the doors may
  not import each other. A test keeps the two the same. Sharing them is a later chore

## From B349's review

- `haptic.test.ts` imports the door once at the top; no 30 s timeout
- The fence also blocks `expo-haptics`, `react-native-reanimated` and `react-native-worklets` in `apps/*`
- `inline-style-phone.grit` also sees an object inside a style list or a style function. Still a warning (B355
  makes it an error). The PR says how many there are

## How it is tested

- Behavior (press, roles, names, states): vitest through react-native-web, as `Icon.test.tsx`. Uniwind does not run there
- Look, size and motion: Playwright on the Storybook build, computed styles, as `visual/phone-door.spec.ts`
- Classes on iOS and Android: `scripts/phone-ui-metro.test.mjs`
- Not checked: a real phone, VoiceOver, TalkBack

## Out of scope

Moving any screen (B351-B354); tab bar, large titles, sheets, round New job button (B351); filter and job type
chips, step bar, capital group labels (the screens that need them); a helper line or fixed prefix on `Input` (first
form that needs one, B379, on both doors); system font (B365); changes in `src/web`; dark mode.
