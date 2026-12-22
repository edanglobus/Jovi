# Shape: web primitives per Figma Components v4 (B342)

Backlog row B342. Umbrella spec `agent-os/specs/2026-12-22-0100-ui-shift-v4` (approved; Buttons,
Color, Type lines in its `shape.md`), ADR 0022, design `design/v4/components.png` (Figma 287:36,
variables read on 2026-12-22). Needs B339 (Inter), B340 (`Icon`), B341 (web door).

## What we build

Seven primitives in `packages/ui/src/web/`, one file each, exported from `@jovi/ui/web`. Same
names and props as the phone primitives (B350). Built on Base UI (`@base-ui/react`) where it
gives keyboard and aria for free (Checkbox, Segmented), plain elements elsewhere. Classes use
v4 semantic tokens only (`bg-action-primary`, never `bg-gray-900`). No preflight (B341), so each
primitive sets its own `box-border`, font and margin.

| Primitive   | Props (plus the native element's own)                                                                                  | Look (Ledger v4.4)                                                                                                                                                                                                                         |
| ----------- | ---------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `Button`    | `variant` primary (default), secondary, tertiary, destructive; `size` sm 36, md 40 (default), xl 48; `icon?: IconName` | Pill (`radius/full`), label 14/600 (xl 16/600). Primary ink, hover `action/primary-hover`. Secondary white + 1 px line. Tertiary no fill, hover `bg/selected`. Destructive `action/destructive`, hover `-pressed`. Press 97%, disabled 50% |
| `Badge`     | `tone` success, warning, error, info, neutral (default); `children` the label                                          | Colored 6 px dot (`status/*`) + 12/500 `text/secondary` label, no fill (umbrella shape: statuses are a dot and plain text)                                                                                                                 |
| `Input`     | `label` (required), `hideLabel?`, `icon?: IconName`, `error?: string`                                                  | 40 high, radius 8, 1 px `border/strong`, focus `border/brand` + ring, placeholder `text/placeholder`, icon `fg/icon`, error line in `status/danger`                                                                                        |
| `Checkbox`  | `label` (required), `hideLabel?`, `checked?`, `defaultChecked?`, `onCheckedChange?`, `disabled?`                       | 16 px box, radius 4, `border/strong`; checked fill `fg/brand` with a white check; the hit target is 24 px                                                                                                                                  |
| `Avatar`    | `name` (required), `size` sm 24, md 32 (default), lg 40                                                                | Round, initials (first letters of the first two words), soft tint picked from the name: neutral, info, success or warning                                                                                                                  |
| `Segmented` | `label` (required, names the group), `options: {value, label}[]`, `value?`, `defaultValue?`, `onValueChange?`          | Track `bg/selected` radius 8, items 32 high 14/600, picked item white with a 1 px line, others `text/secondary`                                                                                                                            |
| `Card`      | `children`, `className`                                                                                                | White, 1 px `border/default`, radius 12, padding 16                                                                                                                                                                                        |

Every interactive primitive shows the 4 px brand focus ring (`focus/ring`) on keyboard focus
only, and keeps a hit target of at least 24 px (umbrella acceptance). Motion: press scale is off
under reduced motion.

## Tokens (Figma names missing in `@jovi/tokens`)

Added as semantic aliases, values from the Figma variables of 287:36: `border/strong` (gray 300),
`border/brand` (brand 300), `fg/brand` (brand 600), `fg/icon` (gray 500), `text/placeholder`
(gray 400), `status/info-bg` (brand 50). New contrast pairs: avatar tints (text on `status/*-bg`),
the checked box (`fg/brand` on white, the white check on `fg/brand`), the input error line.
Figma names that exist under another name keep ours: `action/danger` = `action/destructive`,
`status/*-fg` = `status/*`, `bg/subtle` and `bg/app` = `bg/page`, radius xs/sm/md =
`badge`/`control`/`card`. Figma `bg/hover` (#F1EFEA) is our `bg/selected`; our `bg/hover` stays
gray 50 (table rows, umbrella shape).

## Stories and screenshots

- One story file per primitive in `src/web/` (title `Web/<Name>`), every variant and state
  (hover, pressed, focus shown with forced classes or real focus where the browser allows)
- Storybook loads `@tailwindcss/vite` so web stories get `styles.css`; Playwright runs `web-*`
  stories in a desktop Chrome project (the phone stories stay on the iPhone project)

## Out of scope

DataTable, Dialog, Drawer, Menu, Toast, EmptyState (B343); Nav item and tab bar item (B344,
B351); phone primitives (B350); moving any app screen (B345+).
