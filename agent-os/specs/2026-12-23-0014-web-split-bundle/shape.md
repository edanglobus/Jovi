# Shape: load each web section on its own (B484)

A performance item from the design review (`2026-12-23-0010-web-design-polish`). No product change,
no new look, no new words, no API route, no table.

## Measured on 2026-12-23 (`pnpm --filter @jovi/web build`, gzip)

Today: one script, 1,512 kB (438 kB gzip) plus 7.8 kB CSS, on every page. What is in it:

| Part                                                | gzip, about |
| --------------------------------------------------- | ----------- |
| All of `src/features`                               | 97 kB       |
| react-dom                                           | 64 kB       |
| Base UI and its helpers (shell menus, sheets)       | 54 kB       |
| supabase-js (auth 23, realtime 17, the rest 19)     | 59 kB       |
| `@jovi/shared` contract and zod                     | 60 kB       |
| TanStack (router 25, query 12, table 9)             | 46 kB       |
| i18n words 17, `@jovi/ui/web` 11, tailwind-merge 9  | 37 kB       |

Tried in a throwaway copy, first-load script:

| Step                                                               | gzip   |
| ------------------------------------------------------------------ | ------ |
| `lazyRouteComponent(() => import(door))` alone                     | 413 kB |
| A page file per route, no `sideEffects`                            | 412 kB |
| Page files and `sideEffects` in `apps/web`                         | 364 kB |
| Also `sideEffects` in `packages/ui` and `packages/shared` (chosen) | 330 kB |

Each section then loads 2 to 21 kB more, `/jobs` 52 kB (the table library goes with it). The rest of the
first load is what the shell and log in need: a smaller one means changing vendors or the shell.

## Design

- **Page files**: `src/routes/pages/<route>.ts` is one line, `export { MoneyPage } from
  "../../features/money"`. The route loads that file, not the door: a door loaded by `import()`
  brings all its exports, and the route also needs the door's search check (`moneySearch`) at once, so the bundler
  would keep the whole feature in the first script. Doors stay the only way in
- **`sideEffects`** in `package.json` lets the bundler take one export from a door without the rest:
  - `apps/web`: `["*.css", "./src/main.tsx", "./src/features/ui/index.ts"]`. The `ui` door must be
    listed: it imports `ui.css`, and without it the build silently loses that CSS (seen)
  - `packages/ui`, `packages/shared`: `["*.css"]`. No module there does work on import (checked)
- **`src/lazy-page.tsx`**: `lazyPage(load, name)` wraps `lazyRouteComponent` and turns a failed load
  into `PageLoadError`; `PageError` is the router's `defaultErrorComponent`. Any other error keeps
  the TanStack error view of today
- **Lazy**: `/`, calendar, jobs, estimate, customers, money, insights (3), team, settings (3), setup
  steps 2 and 3, join. **Not lazy**: shell, not found, log in, create account and setup step 1 (the
  guard needs their feature anyway, and a half-typed sign up never meets a missing file)
- **While a section loads**: the page before stays up to 200 ms, then `LoadingState` (each page's own
  loading look) inside the shell; the page replaces it as soon as it is there
  (`defaultPendingMs` 200, `defaultPendingMinMs` 0, `defaultPendingComponent`)
- **Preload**: `defaultPreload: "intent"`: hover, focus or touch of a link loads the section's files.
  The routes have no loaders, so no data is asked. No idle preload: it would load all sections again
- **A file that is gone** (old tab after a deploy): `PageError` reloads the page once. The page
  answers `no-cache`, so the reload gets the new build at the same address
  - TanStack's own reload is not used: it also reloads offline, and in Safari its key is the same for
    every file, so it works once per tab
  - Never a loop: `sessionStorage` `jovi.page-reload` holds the time of the last automatic reload; none
    again within `RELOAD_AGAIN_AFTER_MS` (10 minutes). Storage that can't be read or written: no reload
  - Not while offline (`navigator.onLine` false)
  - Not while a form is open: a dialog with a field in it (`[role="dialog"]` or `alertdialog` holding an
    `input`, `textarea` or `select`; the New job drawer lives in the shell). A page's own form is
    already gone by then: the estimate's leave check asks before the address changes
  - Else `ErrorState` with its words of today; Try again reloads the page
  - Decide in an effect with a module flag, never while rendering: React mounts the error view twice,
    and a check while rendering spends the one reload without doing it (seen in Chrome)
  - A failed preload on hover does nothing by itself
- **API** (ADR 0021, `platform/http/web-host.ts`): no change. It reads every file under `assets/` at
  start, sends `public, max-age=31536000, immutable`, gzip from 1 kB, the page with `no-cache`, and
  answers 404 for a missing `/assets/*` (tests HW2, HW4, HW5). The content policy (`script-src 'self'`) allows the files
- **Size check**: `measureFirstLoad(dist)` in `scripts/perf/bundle.mjs` (beside `measureBundle`) adds the
  gzip size of the script, `modulepreload` and stylesheet files `index.html` names.
  `scripts/web-bundle.mjs <dist>` compares it with `BUDGET_BYTES` = 350,000 (338,000 measured) and reports
  like `phone-bundle.mjs` (table, step summary, `::error::`). A step after Build in the `quality` job
  of `ci.yml`: a fixed number, since this build gives the same size on every machine, unlike the
  phone's. Meant to be bigger? Raise the number in the PR

## Other PRs

#756, #757 and #758 change `features/settings`, `features/jobs` and `features/insights`: nothing in
those folders changes here. If one of them adds a route or renames a page, its page file follows.
