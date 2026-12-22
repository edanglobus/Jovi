# Shape: web UI door `@jovi/ui/web` (B341)

Backlog row B341. Umbrella spec `agent-os/specs/2026-12-22-0100-ui-shift-v4` (approved), ADR
0022, B337 spike report (one `theme.css` passes; the web's unlayered `tokens.css` wins over
Tailwind's `@layer theme`), B338 `@jovi/tokens` (`theme.css`). Phase 2 start: the door and the
wiring, no screen change. Primitives are B342, Inter loading is B339.

## What we build

- **Door**: `packages/ui/src/web/index.ts`, published as `@jovi/ui/web` (package `exports`
  `"./web"`), plus `"./web/styles.css"` (the one stylesheet the web imports). For now the door
  exports `cn` only (shadcn's class joiner: `clsx` + `tailwind-merge`). Vendor code (shadcn,
  Base UI, TanStack Table, Lucide) lives only under `packages/ui/src/web/`
- **`cn` knows our tokens**: `tailwind-merge` is told the v4 text and radius names
  (`text-body`, `rounded-card`, ...) read from `@jovi/tokens`, so `cn("text-body",
  "text-text-primary")` keeps both (size and color) and `cn("rounded-badge", "rounded-card")`
  keeps the last
- **Tailwind v4 wiring** (`packages/ui/src/web/styles.css`):
  `@layer theme, base, components, utilities;` then `tailwindcss/theme.css` (layer theme),
  `@jovi/tokens/theme.css` (layer theme, its `--*: initial` drops Tailwind's default palette),
  `tailwindcss/utilities.css` (layer utilities, `source(none)`), and `@source "./"` so only the
  door's own files are scanned (not the app, whose words make unused classes; Vite skips
  `node_modules`, where the workspace link lives). Screens that move to classes add their own
  `@source` in B343+. **No preflight**: the
  reset would change every screen (margins, buttons, headings). It comes back with B342+ when
  screens move
- **Web app**: `apps/web` depends on `@jovi/ui` (web door only) and `@tailwindcss/vite`
  (`vite.config.ts` plugin); `main.tsx` imports `@jovi/ui/web/styles.css` before
  `./styles/tokens.css`
- **shadcn on Base UI**: `packages/ui/components.json` (style `base-vega`, `rtl: true`, Lucide,
  css `src/web/styles.css`, aliases under `@/web/`, mapped by `packages/ui/tsconfig.json` paths
  for the CLI only). The CLI writes `@/web/...` imports; the app's Vite does not know `@/`, so
  they become relative imports before commit (a test fails on any `@/` import in `src/web`).
  `@base-ui/react` is added by B342 with the first primitive (no unused dependency)
- **Boundaries**: `apps/web` may import `@jovi/ui/web` (`packages/ui/src/web/`) and nothing
  else of `packages/ui`; `packages/ui/src/web/` never imports React Native, Expo or the native
  components. `react-native` becomes an optional peer of `@jovi/ui`, so the web install does not
  pull it in

## How `theme.css` and `tokens.css` live together

Screens keep their look: they use `var(--color-*)` etc. from `tokens.css` (unlayered) and no
class names. Tailwind writes only the theme variables a used class needs, so nothing new
reaches a screen until a class is used. The two files share exactly one name,
`--radius-full` (v3 `999px`, v4 `9999px`); both draw a pill, and the unlayered v3 value wins.
A test pins this: any new shared name fails until it is handled here. B355 deletes `tokens.css`.

## Lint fence (Biome)

- **No vendor UI in apps** (`noRestrictedImports`, error, `apps/**`): `shadcn`, `@base-ui/*`,
  `@base-ui-components/*`, `radix-ui`, `@radix-ui/*`, `@rn-primitives/*`, `uniwind`,
  `nativewind`, `lucide-react`, `lucide-react-native`, `@tanstack/react-table`, `tailwindcss`,
  `tailwind-merge`, `clsx`, `class-variance-authority`. Message: use `@jovi/ui` or
  `@jovi/ui/web`. `packages/ui` is not fenced
- **No raw hex color in apps** (GritQL plugin `scripts/lint/no-raw-hex.grit`, error,
  `apps/*/src/**`): a string, JSX string or template text holding `#` plus 3, 4, 6 or 8 hex
  digits. Use a token
- **Inline style warns on the web** (GritQL plugin `scripts/lint/inline-style.grit`, warning,
  `apps/web/src/**`): `style={{ ... }}`. About 450 today; B342-B348 move them to classes, B355
  makes it an error. The phone (StyleSheet, `style={styles.x}`) is fenced in B349
- `vite.config.ts` may import `@tailwindcss/vite` (config, not app code)

## Out of scope

Primitives and stories (B342), Inter font files and preload (B339), icons (B340), preflight
and the move of screens to classes (B343-B348), primitive-token ban (B355 with the error
switch), the phone (B349+).
