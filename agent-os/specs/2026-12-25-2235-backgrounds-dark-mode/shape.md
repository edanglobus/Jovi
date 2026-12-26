# Shape: backgrounds and dark mode

Edan on 2026-12-25: "choose the backgrounds that you think we must have", "do also regular backgrounds". He approved the
16 screens the same day and chose to build them now, dark mode first. Pictures: `design/v4/backgrounds/`, Figma page 08
(440:6589). **No API, contract, table or permission change.**

## Two choices, never mixed

| Choice     | Values                                                | Default |
| ---------- | ----------------------------------------------------- | ------- |
| Look       | Light, Dark, Same as phone (web: Same as computer)    | Light   |
| Background | Clean (today's colors), Bax's street, Sky, Sand, Sage | Clean   |

- **Light stays the default**, not the phone's own setting: techs read the app outside in the sun
- Saved on the device, not on the account: a phone in the sun and a computer at night want different things. It stays after
  sign out, holds nothing personal, and a broken or unknown saved value means the default
- One tap changes the app at once. Nothing to save
- Always light and clean: everything before log in (log in, create account, reset, join, terms, privacy) and everything a customer sees
  (receipt, estimate, invoice, email, PDF)

## Bax's street

- Only on Today, behind the title. **The first card starts at the same place as on Clean**, so a busy day loses no room
- The look picks the sky, the clock picks the light: Light is morning until 17:00 and evening after it, device time. Dark is always the
  night street. **The app never turns dark by itself in Light**
- Bax waves until 17:00, gives a thumbs up after it, and sleeps after 17:00 only when the day had jobs and all are done or canceled
- One Bax per screen (spec 2026-12-23-1555-bax-character): when Today shows him already (Get started, a new offer, nothing on), the
  street has houses and no Bax
- Houses and Bax give way to words: a long line under the title or large text hides them, the sky stays
- Decoration: hidden from screen readers, not pressable, and on the web it scrolls away with the title (the phone's titles stay in place, so it does too). Nothing moves
- Pictures: `scenes/*.svg`, poses from `design/v4/bax/poses`. Behind `features/brand` as `MascotStreet`; the code never says "Bax".
  The name comes from `MASCOT_NAME` in "{name}'s street". On the phone use a made picture if the app has no SVG drawing yet: no new
  package for this

## Sky, Sand, Sage

A background changes `bg/page`, `bg/selected`, `bg/hover`, `border/default` and the color at the top of a tab page, and nothing else.
The top color runs into `bg/page` over 300 px (web 260). Text, buttons and status colors are the same on every background.

| Background | Look  | Top       | `bg/page` | `bg/selected` | `bg/hover` | `border/default` | `bg/surface` |
| ---------- | ----- | --------- | --------- | ------------- | ---------- | ---------------- | ------------ |
| Sky        | Light | `#CFE0FF` | `#F4F7FC` | `#EBF1FA`     | `#F4F7FC`  | `#DCE4F0`        | same         |
| Sand       | Light | `#F6DEB8` | `#FBF6EE` | `#F6EEE1`     | `#FBF6EE`  | `#EADFCD`        | same         |
| Sage       | Light | `#CBE5D5` | `#F3F8F4` | `#E9F2EC`     | `#F3F8F4`  | `#D9E6DD`        | same         |
| Sky        | Dark  | `#1B3A73` | `#0B1424` | `#1C2B44`     | `#1A2840`  | `#2A3B56`        | same         |
| Sand       | Dark  | `#4A3820` | `#14130F` | `#2A2722`     | `#262420`  | `#3B372F`        | `#201E1A`    |
| Sage       | Dark  | `#1D4636` | `#0C1613` | `#1D2D28`     | `#1A2925`  | `#2B3D37`        | `#16231F`    |

Bax's street uses Sky's colors under the picture.

## Dark values

Checked on 2026-12-25 with `contrast-pairs.ts`: every pair passes in Dark and on all six backgrounds, except words on `bg/mascot`, which stays yellow.
They need a new `text/on-mascot`, `{gray.900}` in both looks.

| Token                        | Dark        |
| ---------------------------- | ----------- |
| `text/primary`               | `#F3F5F8`   |
| `text/secondary`             | `#CBD3DE`   |
| `text/tertiary`              | `#A3AFBF`   |
| `text/quaternary`            | `#93A0B2`   |
| `text/disabled`              | `#66758A`   |
| `text/on-action`             | `#0E1B2B`   |
| `text/link`                  | `#8DB3FF`   |
| `text/placeholder`           | `#66758A`   |
| `bg/page`                    | `#0B1420`   |
| `bg/surface`                 | `#152132`   |
| `bg/hover`                   | `#1A283B`   |
| `bg/selected`                | `#1C2A3D`   |
| `bg/brand-subtle`            | `#182A47`   |
| `bg/brand-selected`          | `#1C3358`   |
| `bg/mascot`                  | `#FFC83D`   |
| `border/default`             | `#2A3A4F`   |
| `border/strong`              | `#45566D`   |
| `border/brand`               | `#4F7BD9`   |
| `action/primary`             | `#F3F5F8`   |
| `action/primary-hover`       | `#D9E0EA`   |
| `action/destructive`         | `#FF9A90`   |
| `action/destructive-pressed` | `#FFB4AC`   |
| `focus-ring`                 | `#8DB3FF52` |
| `money/positive`             | `#5FD3A0`   |
| `status/success`             | `#5FD3A0`   |
| `status/warning`             | `#F7AE68`   |
| `status/danger`              | `#FF9A90`   |
| `status/info`                | `#8DB3FF`   |
| `status/neutral`             | `#CBD3DE`   |
| `status/success-bg`          | `#12352B`   |
| `status/warning-bg`          | `#3A2A17`   |
| `status/danger-bg`           | `#3E2023`   |
| `status/info-bg`             | `#1C3358`   |
| `fg/brand`                   | `#8DB3FF`   |
| `fg/icon`                    | `#93A0B2`   |
| `chart/card-tint`            | `#182C4D`   |
| `chart/kept`                 | `#3A69C8`   |
| `chart/light`                | `#2B4C8C`   |
| `chart/stripe`               | `#4F7BD9`   |
| `chart/parts`                | `#45566D`   |
| `chart/none`                 | `#1C2A3D`   |
| `chart/busy-2`               | `#21396A`   |
| `chart/busy-3`               | `#2B4C8C`   |
| `chart/busy-4`               | `#355DB0`   |
| `chart/late`                 | `#F7AE68`   |
| `chart/best`                 | `#A9C6FF`   |

Shadows: none in Dark, the border does the work (the phone keeps its faint ink shadows: they can't be seen there). The look is set by hand, not by inverting: pictures, photos, logos and Bax keep their colors.

## Encapsulation

- **Values** live once in `@jovi/tokens` (JSON, then `theme.css` and `tokens.ts`). A new background is one block of values, one text and,
  for a picture, one file. No screen changes
- **The choice** is one small module per app, `features/appearance`: reads, saves and applies it. Lists of looks and backgrounds, their defaults
  and the street's rule (sky and pose for a time and a day's jobs) are pure functions in `@jovi/shared`, used by both apps
- **Screens never ask** which look or background is on. They use token names and the page parts (`TabPage`, web page header) draw the rest
- Web: `data-look` and `data-background` on `<html>` swap CSS variables. Set before the first paint by a small script file of our own
  (the page's security rules allow no inline script), so a dark page never flashes white
- Phone: free Uniwind has `Uniwind.setTheme` and `updateCSSVariables`, so classes in `@jovi/ui` follow by themselves. App screens read
  colors once, in `StyleSheet.create`, so they need a hook that gives the colors of the look now. A lint rule then stops fixed colors

## Order and size

The web is close: its screens use tokens. **The phone is the big part**: about 60 files still use the old v3 colors, which have no dark
values. Parts 2 to 5 of the v4 move (B642 to B645) and the clean-up (B355) come first, so nobody makes dark versions of screens that
are about to change.

- **B671** Values: Dark and the backgrounds in `@jovi/tokens`, contrast check for every look and background
- **B672** Web: Dark on every page after log in, Settings > Appearance with Look
- **B673** Web: Background, Bax's street on Today
- **B674** Phone: colors follow the look, in `@jovi/ui` and every screen
- **B675** Phone: Me > Appearance with Look; the system's own parts follow (status bar, keyboard, sheets, menus). `userInterfaceStyle` changes in
  `app.json`, so it needs a new app build
- **B676** Phone: Background, Bax's street on Today

Until B675 a phone has no way to turn Dark on, so B674 can merge in pieces.

## Small choices (Claude's, easy to change)

- 17:00 for the evening; street first after Clean in the list, because it is the one with character
- Phone setup and the start picture stay light: they show before anyone chooses
- Not tried yet on a real phone in the sun. That is for the pilot
