# Shape: UI shift to design v4 (web and phone)

Asked by Edan on 2026-12-22: make web and phone look professional, not "AI-made", Apple-inspired,
one system for both, components reused and encapsulated, and think about speed and structure.
Decision: ADR 0022. Research: `research.md` in this folder.

## Design v4 (Figma page "08 New look · v4", file Zn91RbDfi7swH1Nbhb93Hk)

The look is **Ledger v4.4** (Edan picked it on 2026-12-22 after glass v4.1, clean v4.2 and clean
glass v4.3, which are kept in Figma marked superseded).

| Section                      | Figma node | Repo picture                   |
| ---------------------------- | ---------- | ------------------------------ |
| Foundations                  | 288:230    | `design/v4/foundations.png`    |
| Components                   | 287:36     | `design/v4/components.png`     |
| Ledger v4.4 screens + motion | 303:1707   | `design/v4/screens-ledger.png` |

Frames to build from: web Jobs 303:1709, web Today 303:1937, phone Today 303:2072, phone Job
303:2145, phone Close the job 303:2203, Motion and feel card in the same section. The older v4
sections (290:200, 291:434) use the same variables but not every Ledger detail: follow 303:*.
Figma variables: `Jovi v4 / Color` (primitive + semantic, plus `money/positive`) and
`Jovi v4 / Radius & Space`.

## Rules the screens follow

- **Color (Ledger)**: calm like a bank statement. Page warm paper `gray/50 #F7F6F3`, cards white
  with a crisp 1 px `gray/200 #E6E3DC` line, the same line between sidebar, rows and list items.
  Text is deep ink `gray/900 #0E1B2B`. Jovi blue
  `brand/600 #155EEF` only for the logo, links, Tertiary buttons and focus. `money/positive #0B7A55` (evergreen)
  only for money earned and growth (+12%): the only green. Statuses are a small colored dot and
  plain `text/secondary` label, no fill. Canceled money is struck through. Avatars get a soft
  tint per person. No gradients, no glow, no colored background
- **Type**: Apple's system font where it exists, Inter elsewhere (Edan 2026-12-22). Web stack
  `-apple-system, BlinkMacSystemFont, system-ui, "Inter", sans-serif` (SF Pro shows on Apple
  devices; SF Pro files may not be served or bundled: Apple's license allows mock-ups only).
  Phone: iOS system font, Inter on Android. Figma keeps Inter as the stand-in. Web body 14/20, phone body 16-17. Titles Semi Bold with -2% tracking (web page
  title 30/38, phone large title 34/41 Bold). Money uses tabular numbers
- **Buttons** (Apple-style white, Edan 2026-12-22): Primary = white (`bg/surface`), 1 px ink
  border (`text/primary`), ink Semi Bold label and icon, shadow 0 1 2 at 8%. Secondary = white,
  1 px `border/strong` line, `text/secondary` Medium label. Hover = `bg/hover` fill. Pressed =
  `bg/hover` + scale 97% on a spring. Focus ring 4 px brand at 24%. Disabled 45% opacity.
  Tertiary = blue label (`text/brand`), no border, hover `brand/25`: for See more, Open
  calendar, Edit and info actions. Destructive (red) unchanged. Phone round New job button: white, 1 px ink border.
  All pill shaped (`radius/full`). Web sm 36 / md 40, label 14/600. Phone xl 48, label 16/600.
  One Primary per view. Figma: Button set 287:448, states card 312:2473
- **Tables (web)**: white card, radius 12, header row 44 on `gray/50` with 12/500 labels, rows 64
  with two lines (title + gray detail), checkbox column, avatar initials, right-aligned money,
  hairline row lines, hover `gray/50`, selected `gray/100`. Active filters show as a
  row of Filter chips (component 321:2513: white pill, 1 px line, label + x) under the toolbar,
  led by "Showing N of M jobs" and ended by a blue "Clear all", footer "Page 1 of N" + Previous/Next
- **Phone**: large title, inset grouped lists (radius 16), one hero card for the next job,
  floating white tab bar (active tab sits on a soft blue `brand/50` pill, blue icon and label) (Today, Jobs, Money, Me) plus a round New job button, sticky white action
  bar for the main action, sheets with a grabber and Cancel on the left
- **Icons**: Lucide (`lucide-react`, `lucide-react-native`), 20 px in web controls, 22-24 on
  the phone, 2 px stroke, behind one `Icon` component with a name map

- **Motion and feel** (Figma card in 303:1707): soft springs (about 0.35 s) for sheets, drawers
  and the tab bar; buttons and rows press to 97%; sheets slide up on the phone, drawers on web;
  the tab bar shrinks on scroll down; money rolls to its new value; first-load rows rise 8 px,
  30 ms apart; haptics with meaning on the phone (success on close job and offer taken, light
  tick on pickers, warning on errors); all motion off under reduced motion, nothing loops

## Structure

- `packages/tokens` (new, `@jovi/tokens`): DTCG JSON → `theme.css` (Tailwind v4 `@theme` + CSS
  variables) and `tokens.ts`. `@jovi/shared` re-exports `tokens.ts` so old imports keep working
- `packages/ui`: two doors with the same names. `@jovi/ui` (phone) and `@jovi/ui/web` (web).
  Vendor code (shadcn, Base UI, RNR, Uniwind, TanStack Table, Lucide) only inside `packages/ui`
- `apps/web/src/features/ui` keeps only app logic helpers; its components move to `@jovi/ui/web`
- Lint fence: no vendor UI imports in `apps/*`, no raw hex, no primitive tokens; inline `style`
  warns until B355 turns it into an error

## Out of scope

Dark mode (tokens are ready for it), new features, copy changes beyond what a screen needs,
iPad layout.
