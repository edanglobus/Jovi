# Design tokens (Figma variables)

From the Figma file on 2026-12-13. Names are the Figma names; `packages/ui/src/tokens.ts` must use the same names (a code PR updates it when these change). Bind colors to these, never raw hex.

Use **Jovi v3 / Color** for app screens. **Jovi / Color** is used by the web shell (sidebar, page canvas). The old "Jovi v2 / Color" collection is legacy: do not use it.

## Jovi v3 / Color

| Name              | Value     | Use                                     |
| ----------------- | --------- | --------------------------------------- |
| `bg`              | `#F7F7F9` | App background                          |
| `surface`         | `#FFFFFF` | Cards, sheets, rows                     |
| `label`           | `#111114` | Primary text                            |
| `label2`          | `#5E5E66` | Secondary text, subtitles               |
| `label3`          | `#62636E` | Hints, placeholders, captions           |
| `sep`             | `#E3E3E8` | Dividers and borders                    |
| `accent`          | `#2549CC` | Links, selection, charts. Use sparingly |
| `accent-soft`     | `#E7EDFD` | Selected backgrounds                    |
| `accent-fill`     | `#D1E0FF` | Main button (soft blue)                 |
| `accent-fill-ink` | `#0040C1` | Text on the main button                 |
| `ok`              | `#176C42` | Done, paid, positive change             |
| `ok-soft`         | `#E5F4EA` | Success backgrounds                     |
| `warn`            | `#855014` | Waiting, attention                      |
| `warn-soft`       | `#FFF1DF` | Warning backgrounds                     |
| `red`             | `#B12D29` | Destructive, errors, negative change    |
| `red-soft`        | `#FBE9E7` | Error backgrounds                       |
| `ink`             | `#111114` | Primary buttons, active chips           |
| `warm`            | `#F7F6F3` | Ask Jovi screens background             |
| `soft`            | `#EFEEEA` | Pressed and inactive fills              |
| `glass`           | `#FFFFFF` | Glass sheets (use at 70-85% with blur)  |

## Jovi / Color (web shell, from the restructure)

| Name            | Value     | Use |
| --------------- | --------- | --- |
| `bg/canvas`     | `#F5F3EF` |     |
| `bg/surface`    | `#FFFFFF` |     |
| `bg/sunken`     | `#ECE9E3` |     |
| `ink/primary`   | `#1B1A17` |     |
| `ink/secondary` | `#5C5850` |     |
| `ink/tertiary`  | `#7A756B` |     |
| `ink/inverse`   | `#FFFFFF` |     |
| `line/default`  | `#E2DED6` |     |
| `line/strong`   | `#CFC9BE` |     |
| `go/solid`      | `#17704A` |     |
| `go/soft`       | `#E2F0E8` |     |
| `warn/solid`    | `#8A5700` |     |
| `warn/soft`     | `#FAEFD8` |     |
| `stop/solid`    | `#B42318` |     |
| `stop/soft`     | `#FBE6E3` |     |
| `info/solid`    | `#1D5BA6` |     |
| `info/soft`     | `#E3ECF7` |     |

## Jovi / Space & Radius

| Name          | Value | Use             |
| ------------- | ----- | --------------- |
| `space/4`     | `4`   |                 |
| `space/8`     | `8`   |                 |
| `space/12`    | `12`  |                 |
| `space/16`    | `16`  |                 |
| `space/20`    | `20`  |                 |
| `space/24`    | `24`  |                 |
| `space/32`    | `32`  |                 |
| `radius/sm`   | `10`  | Controls        |
| `radius/md`   | `14`  | Cards, surfaces |
| `radius/lg`   | `20`  | Sheets          |
| `radius/xl`   | `28`  |                 |
| `radius/pill` | `999` |                 |

## Text styles

| Style              | Font                | Size | Line height | Letter spacing |
| ------------------ | ------------------- | ---- | ----------- | -------------- |
| `Jovi/Large title` | Geist SemiBold      | 34   | 38px        | -1px           |
| `Jovi/Title 1`     | Geist SemiBold      | 28   | 32px        | -0.8px         |
| `Jovi/Title 2`     | Geist SemiBold      | 22   | 26px        | -0.5px         |
| `Jovi/Headline`    | Geist SemiBold      | 17   | 22px        | -0.2px         |
| `Jovi/Body`        | Geist Regular       | 17   | 24px        | -0.2px         |
| `Jovi/Callout`     | Geist Regular       | 15   | 20px        | -0.1px         |
| `Jovi/Subhead`     | Geist Medium        | 14   | 18px        | 0px            |
| `Jovi/Footnote`    | Geist Regular       | 13   | 18px        | 0px            |
| `Jovi/Caption`     | Geist Medium        | 12   | 16px        | 0px            |
| `Jovi/Number XL`   | Geist Mono SemiBold | 40   | 44px        | -0.48px        |
| `Jovi/Number L`    | Geist Mono SemiBold | 24   | 28px        | -0.48px        |

Money and big numbers use Geist Mono with tabular figures. No text below 12 px.

In code every v3 style is set in Apple's system font on Apple devices and in Inter elsewhere (B339,
B365, ADR 0022), and money uses that font's tabular figures, not a mono font.

## Effects

| Style                | Value                                                                         |
| -------------------- | ----------------------------------------------------------------------------- |
| `Jovi/Shadow float`  | drop shadow 0 4 blur 14, `#12141C` at 14% (floating + button, sheets, panels) |
| `Jovi/Shadow card`   | none (cards use a 1 px `sep` border, radius 14)                               |
| `Jovi/Shadow button` | none                                                                          |
| `Jovi/Focus ring`    | `#2F5BEA` at 10%                                                              |

## Layout rules

- Phone frame 390 x 844. Tap targets at least 48 x 48. Body padding 16
- Floating tab bar x 16, width 286, height 62, 16 above the home indicator; round + (64, radius 32) at x 310 in the same row
- Cards: `surface`, 1 px `sep` border, radius 14, no shadow. Sheets radius 20
- Web: sidebar 240, content 1152 wide at 24 padding, frame 1440 x 1024
- Status color always comes with a word (badge label), never color alone
