# Shape: Owner web scaffold (B95)

## Scope

The empty, runnable owner web app in `apps/web` (ADR 0016): React + Vite + TypeScript, TanStack
Router and TanStack Query, config read at startup from `/config.json` and checked with zod (fail
fast), every word through `t()`, Vitest, a CI build, and `standards/web/`. No screens yet: log
in is B97, the owner layout B99. The one page shows the product name, so the app runs end to end.

## Decisions (small, reversible, autopilot)

- **Config schema = the phone app's schema.** `config.json` uses the same names as the app's
  `EXPO_PUBLIC_*` values (`standards/global/config.md`), so the web calls `parseAppConfig` from
  `@jovi/shared`. One schema, so the drift test is "`public/config.json` keys = `appConfigKeys`"
- **Committed `public/config.json` holds safe local values** (local, every url empty = features
  off). A deployed environment serves its own file in its place (B107); the build is the same
- **Code-based TanStack Router routes** in `src/routes/` (no file generator), so there is no
  generated file to keep in sync. Can move to file routes later
- **Start before render**: `main.tsx` loads config first. A bad or missing file shows one
  "can't start" page (words from `t()`), and the console names the bad variables, never values
- Tests are plain Vitest in node (pure TS, plus `renderToString` for the two pages): no jsdom

## Routes

None (no API change).

## Out of scope

- Shared tokens and CSS variables, `createApiClient` in the browser: B96
- Log in: B97. Removing Expo web from `apps/mobile`: B98. Layout and states: B99
- Hosting and per-environment `config.json`: B107
