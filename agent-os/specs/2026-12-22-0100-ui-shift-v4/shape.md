# Shape: UI shift to design v4 (web and phone)

Asked by Edan on 2026-12-22: make web and phone look professional, not "AI-made", Apple-inspired,
one system for both, components reused and encapsulated, and think about speed and structure.
Decision: ADR 0022. Research: `research.md` in this folder.

## Design v4 (Figma page "08 New look · v4", file Zn91RbDfi7swH1Nbhb93Hk)

| Section                  | Figma node | Repo picture                          |
| ------------------------ | ---------- | ------------------------------------- |
| Foundations              | 288:230    | `design/v4/foundations.png`           |
| Components               | 287:36     | `design/v4/components.png`            |
| Web: Jobs, Today         | 290:200    | `design/v4/web-jobs-and-today.png`    |
| Phone: Today, Job, Close | 291:434    | `design/v4/phone-today-job-close.png` |

Frames: web Jobs 290:201, web Today 290:623, phone Today 291:435, phone Job 291:581, phone Close
the job 291:675. Figma variables: `Jovi v4 / Color` (primitive + semantic) and
`Jovi v4 / Radius & Space`.

## Rules the screens follow

- **Color**: page `gray/50` (web) or `gray/100` (phone grouped), cards white with a 1 px
  `gray/200` border (web) or a very soft shadow (phone). Text `gray/900`, secondary `gray/600`.
  One blue (`brand/600 #155EEF`) only for the main action, links, focus ring and active tab.
  Status = soft badge (bg 50, border 200, text 700, dot). No gradients, no glow
- **Type**: Inter. Web body 14/20, phone body 16-17. Titles Semi Bold with -2% tracking (web page
  title 30/38, phone large title 34/41 Bold). Money uses tabular numbers
- **Buttons**: Primary, Secondary, Tertiary, Destructive. Web sm 36 / md 40, radius 8, label
  14/600. Phone xl 48 capsule, label 16/600. Primary has a 1 px inner highlight and a soft
  shadow. One Primary per view. Focus ring 4 px brand at 24%
- **Tables (web)**: white card, radius 12, header row 44 on `gray/50` with 12/500 labels, rows 64
  with two lines (title + gray detail), checkbox column, avatar initials, right-aligned money,
  hairline row lines, hover `gray/50`, selected `brand/25`, footer "Page 1 of N" + Previous/Next
- **Phone**: large title, inset grouped lists (radius 16), one hero card for the next job,
  floating glass tab bar (Today, Jobs, Money, Me) plus a round New job button, sticky glass action
  bar for the main action, sheets with a grabber and Cancel on the left
- **Icons**: Lucide (`lucide-react`, `lucide-react-native`), 20 px in web controls, 22-24 on
  the phone, 2 px stroke, behind one `Icon` component with a name map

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
