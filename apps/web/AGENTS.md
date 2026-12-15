# Owner web (apps/web)

React + Vite single page app for owners (ADR 0016). Techs use the phone app. Never import from
`apps/mobile` or `@jovi/ui` (React Native); share through `@jovi/shared`.

## Layout

- `src/routes/`: thin TanStack Router routes, wired in `src/router.ts`. A route renders a page
  from a feature, nothing more
- `src/features/<f>/`: pages, components, hooks, API calls of one feature. `index.ts` is the door
- `src/config.ts`: reads `/config.json` at startup (never `import.meta.env` for settings)
- `src/api.ts`: `getApi()`, the typed API client (`createApiClient` from `@jovi/shared`). It sends
  the tab's token; a 401 for that token signs out
- `src/features/auth/`: log in by phone code, the session (tab `sessionStorage` only) and
  `AuthGate`, the root guard (signed out: `/log-in`; no `job.view_all`: "use the phone app").
  Its `supabase-auth-client.ts` is the only supabase-js importer, so the `LiveJobs` port lives here for now
- `src/features/shell/`: `AppShell` (sidebar + content), `NAV_SECTIONS` (one line per section),
  `ComingSoonPage`, `NotFoundPage`. Section routes hang on the `shell` layout route
- `src/features/dashboard/`: `/`, the owner's today board (B100): stat cards, Needs attention,
  Team jobs today from `/v1/board` (+ `/v1/balances` with `balance.view_all`), asked again on
  each job change through Supabase Realtime (B122, `live.ts`, `use-live-board.ts`), else every
  4 s (60 s while live) while the tab is visible. Logic in `dashboard.ts`; `DashboardPanel` is the page without hooks
- `src/features/calendar/`: `/calendar`, one business day by technician (B104): Unassigned plus a
  column per tech from `/v1/calendar` (`days` 1), or the week Monday to Sunday (B146, `days` 7,
  a column per day, "All techs" filter), asked every 15 s while the tab is visible. View, day and
  filter are page state, not the URL. Time
  code (`placeBlock`, `lanes`, `nowLine`, `shiftDay`) comes from `@jovi/shared`, shared with the
  phone. Logic in `calendar.ts`; `CalendarPanel` is the page without hooks
- `src/features/ui/`: web components (`PageHeader`, `Table`, `Drawer`, states, banners),
  `pageState`, `useOnline`, `useVisible`, `useNow` and `viewAllBusiness` (the business an owner
  page shows). Look here before writing a component or a page hook
- `src/api-failure.ts`: `valueOrThrow` / `codeOf`, so a failed call throws its code for TanStack
  Query. Apart from `api.ts` so tests can fake `getApi` and keep these
- `src/styles/tokens.css`: CSS variables from the shared tokens. Written, never edited
- `src/i18n/`: every word on screen, `t("key")`
- `test/`: test helpers that use vitest (`auth.fake.ts`, `board.fake.ts`, `react-tree.ts` for pages in node). Outside `src/`, since shipped code may
  not import dev dependencies (`pnpm boundaries`)
- Standard: `@agent-os/standards/web/app.md`

## Commands

```bash
pnpm --filter @jovi/web dev        # http://localhost:5173, reads public/config.json
pnpm --filter @jovi/web build      # static files in dist/, config.json included
pnpm --filter @jovi/web typecheck
pnpm --filter @jovi/web test       # vitest: node project + dom project (*.dom.test.tsx, happy-dom)
pnpm --filter @jovi/web tokens     # rewrite src/styles/tokens.css after a token change
```
