# Acceptance: phone building blocks on v4 (B350)

Each line becomes one test with the same words, unless marked (run): then the build phase runs it and
puts the result in the PR. "Phone X" is X from `@jovi/ui`.

## Same names as the web

- [ ] Given Button, Badge, Input, Checkbox, Avatar, Segmented, Card, GroupCard and ListRow, then `@jovi/ui` and
      `@jovi/ui/web` both export them
- [ ] Given the types `ButtonVariant`, `ButtonSize`, `BadgeTone` and `AvatarSize` of both doors, then they are the same
      (typecheck fails when they differ)
- [ ] Given the same names, then the phone and the web `Avatar` show the same initials and the same tint
- [ ] Given a new phone component, when `className` is passed, then typecheck fails

## Button

- [ ] Given a phone Button with no variant or size, then it is primary and xl: 48 high, white, ink border, ink 16/600
      label, a shadow, fully round
- [ ] Given each variant, then secondary is white with the `border/strong` line and a gray 500 label, tertiary is
      blue with no fill and no border, and destructive is red with a white label
- [ ] Given sm and md, then the look is 36 and 40 high and the touch target is at least 44 by 44
- [ ] Given `icon`, then it is drawn before the label in the label's color (16 on sm, 20 on md and xl) and is hidden
      from screen readers
- [ ] Given a press, then `onPress` runs once; given `disabled`, then it does not run, the button is announced as
      disabled and drawn at 45% (destructive 50%)
- [ ] Given `loading`, then a spinner takes the icon's place, the label stays, a press does nothing and the
      button is announced as busy
- [ ] Given a pressed Button, then primary and secondary fill with `bg/selected`, tertiary with `bg/brand-subtle` and
      destructive with `action/destructive-pressed`

## Press motion

- [ ] Given motion is on, when a Button is pressed, then it scales to 97% and is still 350 ms later, and it goes back
      to 100% when released
- [ ] Given reduced motion is on, when a Button is pressed, then its scale stays at 100%, like the web
- [ ] Given the phone has not yet said if reduced motion is on, when a Button is pressed, then its scale stays at 100%
- [ ] Given reduced motion is turned on while the app is open, when a Button is pressed next, then it does not scale
- [ ] Given many Buttons on a screen, then the app listens for reduced motion once

## Badge, Avatar, Card

- [ ] Given each Badge tone, then the dot has its status color, the text is `text/secondary`, there is no fill, and the dot
      is hidden from screen readers
- [ ] Given `<Avatar name="Dana Rosen">`, then it shows "DR", is read as "Dana Rosen" once, and is 24, 32 or 40 wide
- [ ] Given a Card, then it is white with a 1 pt `border/default` line, radius 24 and padding 20

## Input

- [ ] Given an Input, then its label is above it and names it; given `hideLabel`, then the label is not drawn and
      still names it
- [ ] Given an Input, then it is at least 48 high with 16 text, radius 12 and a `border/strong` line, and
      `border/brand` when focused
- [ ] Given `error`, then the text is under the field in `status/danger`, the line is red also when focused, and the
      error is read with the field, after the caller's own hint
- [ ] Given a value typed, then `onChangeText` gets it; given `disabled`, then it cannot be edited and is announced
      as disabled
- [ ] Given a placeholder, then its color is `text/quaternary` (at least 4.5:1 on white)

## Checkbox

- [ ] Given a press on the box or on its label, then `onCheckedChange` gets the new value once; given `disabled`,
      then it does not run
- [ ] Given `checked` from the caller, then a press does not change the box by itself; given `defaultChecked`, then it does
- [ ] Given `indeterminate`, then it is announced as mixed with the minus icon, and a press gives `true`
- [ ] Given a Checkbox with or without `hideLabel`, then its target is at least 44 by 44 and the label names it

## Segmented

- [ ] Given options, then they are a named radio group, one radio each, with the picked one checked
- [ ] Given a press on another option, then `onValueChange` gets its value once and one `tick` haptic plays; given a
      press on the picked one, then neither happens
- [ ] Given `value` from the caller, then the pick follows it; given `defaultValue`, then it moves by itself
- [ ] Given `disabled`, then no press changes the pick
- [ ] Given a Segmented, then the track is 36 high, the options are equally wide and each target is at least 44 high

## GroupCard and ListRow

- [ ] Given a GroupCard with a title and three rows, then the title is a heading on a `bg/selected` band, there is a line
      between rows and none after the last, and the corners are 24
- [ ] Given no title, then there is no band and no line above the first row; given `note`, then it is under the rows, or
      in their place
- [ ] Given a ListRow with `onPress` and no `end`, then the whole row is one button named by its title and line, it
      shows a chevron, and a press runs `onPress` once
- [ ] Given a ListRow with `onPress` and a Button as `end`, then they are two buttons, neither inside the other, and
      pressing one does not run the other
- [ ] Given a ListRow without `onPress`, then it is not a button and has no chevron
- [ ] Given `tone` warning or error, then only the line has that color; given `avatar`, then the name is read once
- [ ] Given a long title at 320 wide, then it wraps, and `end` and `amount` stay inside the card

## On iOS and Android

- [ ] Given every class the new components use, when Uniwind's Metro transformer runs for iOS and for Android, then each
      makes a native style, and no value holds uncompiled text (`vars[`, `color-mix`)
- [ ] Given the new components, then no `Animated.View` has a `className`
- [ ] Given a control with text, then its height is a minimum (`min-h-*`), never fixed

## Today's screens

- [ ] Given `@jovi/ui`, then `LegacyButton` has the props, variants and sizes `Button` had before
- [ ] Given `apps/mobile/src`, then every use of the old button imports `LegacyButton`, and the diff there is only
      imports and type names
- [ ] Given every phone and web story that exists today, when screenshotted, then no existing baseline changes, except
      the Button story's own import (run)
- [ ] Given `pnpm --filter @jovi/mobile test` and `typecheck`, then both pass (run)

## Bundle and cold start

- [ ] Given `packages/ui/src/index.ts`, then nothing it reaches imports Reanimated, Worklets or `tailwind-merge`
- [ ] Given `expo export` for iOS and Android, then each Hermes bundle is at most 10% over the size before B349
      (B349's PR: iOS 4,650,256 and Android 4,654,216 bytes), measured on one machine (run; sizes in the PR)
- [ ] Given `package.json` of the app and of `@jovi/ui`, `app.json` and `eas.json`, then no native package is added

## Left from B349's review

- [ ] Given `haptic.test.ts`, then it imports the door once at the top, has no timeout of its own and keeps its four tests
- [ ] Given `expo-haptics`, `react-native-reanimated` or `react-native-worklets` imported in `apps/mobile/src` or
      `apps/web/src`, when lint runs, then it fails; in `packages/ui/src` it passes
- [ ] Given `style={[styles.x, { padding: 4 }]}` or `style={() => [styles.x, { padding: 4 }]}` in `apps/mobile/src`, when
      lint runs, then it warns (exit 0); `style={[styles.x, styles.y]}` does not warn

## Permissions

- None: no route, table, role or phone permission. UI pieces only

## Out of scope

- As listed in `shape.md`. A real phone, VoiceOver and TalkBack are not checked here; cold start is measured in B355
