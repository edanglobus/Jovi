# Owner web app (apps/web)

ADR 0016: the owner web is its own React + Vite single page app. Owners only; techs use the phone.

- **Layout**: `src/routes/` holds thin TanStack Router routes (code-based, wired in
  `src/router.ts`), each rendering a page from a feature. `src/features/<f>/` has `index.ts`
  (the door), `pages/`, `components/`, `hooks/`, `api.ts`. `src/i18n/` holds every word
- **One file per section** (B484): a new page is a route plus a one-line page file in
  `src/routes/pages/`, loaded with `lazyPage` (steps in `apps/web/AGENTS.md`). CI fails when the first
  load passes the budget in `scripts/web-bundle.mjs`
- **Config**: `src/config.ts` fetches `/config.json` once at startup (no cache) and checks it
  with `parseAppConfig` from `@jovi/shared`: the same names and schema as the phone app's
  `EXPO_PUBLIC_*` values, and refuses unknown keys. Pages read it with `getConfig()`. Bad or missing config shows the "can't start" page and logs the bad
  names, never values. Never read `import.meta.env` for settings: Vite bakes it into the build,
  and one build runs in every environment (`global/config.md`); a test fails on any
  `import.meta.env` in `src/`. A fact of the build itself (its commit) comes from `src/build-info.ts` (B328)
- **`public/config.json`** is committed with safe local values (every url empty = off). Each
  deployed environment serves its own file in its place (B107). It is public: never a secret
- **Server data** through TanStack Query; the API decides, the web shows. Offline a read waits for the
  connection; a write fails at once and is never sent later by itself (`src/query-client.ts`, B604)
- **Text** through `t()`. Words fit any service business. A long document (Terms, Privacy) is data in its
  feature's `content/`, loaded with its page, not in `en.ts` (B325)
- **Styles** use the CSS variables in `src/styles/tokens.css` (`var(--color-accent)`), made from
  the `@jovi/shared` tokens by `pnpm --filter @jovi/web tokens`; a test fails when it is stale
  and on any raw hex color elsewhere in `src/`. Start/end, never left/right (RTL lint). v4 tokens
  live in `@jovi/tokens` (`theme.css`, Tailwind v4), loaded through `@jovi/ui/web/styles.css`
  (B341, no preflight); the unlayered `tokens.css` wins the one shared name (`--radius-full`), a
  test pins that list. Screens move to classes from B343
- **Font**: the system font on Apple devices, Inter on all others (B365). The list is `font.sans` in
  `@jovi/tokens`: Apple names, then Inter, then `system-ui` (before Inter it would hide Inter on
  Windows and Android). Inter is self-hosted (B339): `public/fonts/` (a byte copy of
  `@fontsource-variable/inter`), `@font-face` with `font-display: swap` in `src/styles/fonts.css`.
  Never preload it, Apple devices would download it too: the hidden word in `index.html` asks for it
  early. Never a font CDN, never an SF Pro file (Apple's license). Money digits are tabular (`td`, `data-money`)
- **Lint fence** (B341, ADR 0022, `biome.json`): no vendor UI import in `apps/` (shadcn, Base UI,
  Radix, RNR, Uniwind, Lucide, TanStack Table, Tailwind helpers: use `@jovi/ui/web`), no raw hex
  string in `src/` (`scripts/lint/no-raw-hex.grit`, tests left out), and `style={{...}}` warns
  (`scripts/lint/inline-style.grit`) until B355 makes it an error. `pnpm lint` shows about 450 of
  those warnings: `pnpm exec biome check . --diagnostic-level=error` shows errors only
- **API calls** through `getApi()` (`src/api.ts`), the shared typed client. It carries the session
- **Session**: supabase-js with `storage: tabStorage` (the tab's `sessionStorage`), never
  `localStorage`; a closed tab signs out. With "Stay logged in for 30 days" (B118) the refresh
  token lives only in the API's HttpOnly `__Host-` cookie (`/auth/web-session/*` on the web's own
  origin) and the access token only in memory; the box shows only with `EXPO_PUBLIC_WEB_STAY_LOGGED_IN=on`. Sign-in logic comes from `@jovi/shared` (`packages/shared/src/auth/`);
  only `features/auth/supabase-auth-client.ts` imports supabase-js
- **One session owner** (B394, B396): only `features/auth/session-owner.ts` says who is signed in and
  writes the tab's session. A call that can answer late carries the run it was asked in, and its
  answer is dropped once that run is over. The API keeps one cookie per session (the name holds the
  session id), so a late `Set-Cookie` never touches the next person's
- **`sessionStorage` flag** `jovi.web-session-left` (no id, no secret). "1": this browser may still
  remember a session, so a log out that fails keeps the person signed in to try again. "2" (B442):
  as "1", and Log out was pressed here; the tab never looks at the cookie until someone logs in
- **A session that dies after that press** (a 401, or supabase-js finds it dead) takes the data and
  the tokens away, not the retry: the page shows only the small `LogOutCard` (B442). With "1" or no
  flag a 401 ends the tab's session and log in shows
- **A 401 is compared with the newest token** of this person that the tab handed out or holds, also one
  that supabase-js got while a log in runs (B491). A 401 for an older one is late and does nothing
- **Per-person state goes with the session run** (B390): saved reads, page state and drafts end when
  the person logs out or changes (`src/session-end.tsx`). State kept outside React and the page's
  `QueryClient` (a module value, `sessionStorage`) needs its own `sessionRun.onEnd` step, and a
  stored key holds the user id. Never make another `QueryClient` in shipped code
- **The three `localStorage` values**: this browser's random device id, `jovi.device-id`
  (`device-storage.ts`, `device-id.ts`, B276), sent with each log in (B262), and the look and background,
  `jovi.look` and `jovi.background` (`features/appearance`, B672, B673), never sent. No secret, no personal data, never logged. Sessions, tokens and drafts never go to `localStorage`
- **Live data** (B122): `getWebAuth().liveJobs` (`LiveJobs` port, Supabase Realtime on the same
  client, so it carries the session) tells a page its board changed; the page only asks the API
  again (TanStack `invalidateQueries`), never reads the row. Never publish a table with personal
  columns (Realtime sends whole rows, ADR 0011): publish a signal table like
  `jobs.board_changes` (business id + time, bumped by a trigger), with RLS deciding who gets it.
  No Supabase in config: the watch stays `down` and the page keeps polling
- **Owners only**: `AuthGate` shows "use the phone app" when no business gives `job.view_all`
  (`canUseOwnerWeb`, token claim, display only; the API checks every call)
- **Boundaries** (`pnpm boundaries`): no React Native, Expo or `@jovi/ui` (the phone door); only
  `@jovi/ui/web` from `packages/ui`; never import another
  app; features only through `index.ts`
- **Shell** (B99): owner pages hang on the pathless `shell` layout route (`routes/shell.tsx`,
  `AppShell` = `WebSidebar` + content); `/log-in` stays outside it, unknown URLs hit the `$`
  route (`NotFoundPage`). Sidebar sections are one list, `NAV_SECTIONS` in
  `features/shell/nav.ts`, shown by action (display only). Log out sits in the user footer's menu
  (B393). Under 900 px (`useNarrowWindow`) the sidebar starts collapsed (B402): check a new toolbar
  or sidebar control at 390 px too. Under 600 px is a phone (`usePhoneWindow`, B415): the sidebar opens
  over the page. Phone looks of shared parts are the one media block in `features/ui/ui.css` (B416).
  A new section page swaps one
  `routes/<section>.tsx` from `ComingSoonPage` to `lazyPage` over its page file
- **Dark** (B672): colors only from tokens, and check a new part in Dark too. No shadow, veil or line made of `text/primary`
  without a `dark:` look: it turns white
- **On the page itself** (B673): a page can have a colored background with a drawing. There `text/link`, `status/warning` and `text/quaternary` are too weak
  with no card under them: use `text/primary`, `secondary` or `tertiary`; an inner page has a `Breadcrumb` (`JobBreadcrumb` for a job's page) of `features/ui`, in the header's `eyebrow`. Below the title, words need a card or the class `on-page`
- **A message after an action** ("Lucy Hart sent to Chris", Change): `useSentMessage` of `features/ui`, over the web `Toast`; the shell's `Messages` is its place. In a test a toast is a `role="dialog"` too
- **Components**: `features/ui` (door `index.ts`) holds `PageHeader`, `Drawer` (optional `eyebrow` line above the title),
  `Dialog` (centered check, `role="alertdialog"`), `Pill`, `EmptyState`, `LoadingState` (optional `label`), `ErrorState` (optional `title`, `body`), `Banner`/`OfflineBanner`,
  `Button`, `Icon` (from `@jovi/ui/web`: Lucide, names in `packages/ui/src/icons/names.ts`), `cardStyle`; numbers in a row are `StatStrip`, charts `ChartCard` with one of its charts (`packages/ui/AGENTS.md`), all from `@jovi/ui/web`. Reuse them, named like the Figma library. A table is
  `DataTable` with a `card` for under 900 px. Owner tables also take from `features/ui` `PageSearch`, `useDebouncedSearch`
  (`SEARCH_DEBOUNCE_MS`, `searchText`), `oneLine`,
  `useBusinessDay` (time zone) and `firstBusinessWith(businesses, actions)`. Links use `AppLink` (plain `<a>` in tests, the router's
  `Link` inside the shell)
- **Page states**: `pageState()` (`loading | empty | error | offline | ready`) and `showsData()`
  from `features/ui`; `useOnline()` for the browser's connection. Loaded data stays under the
  offline banner
- **File downloads**: bytes the API answers (base64) become a `Blob`, a hidden `<a download>` is
  clicked and removed, and the object URL is freed a moment later (`downloadFile` in `features/ui/download.ts`).
  A signed link (a queued export, B303) is read on the click, opened the same way and dropped:
  never shown, put in a query cache, logged or put in the app's URL (`downloadLink`, same file).
  For a PDF pass `newTab`: the browser shows it instead of saving it, so without `newTab` it would
  take the app's place in the tab (B336)
- **Tests**: Vitest in node next to the code; pages checked with `renderToString`. Keep page
  logic in plain `.ts` files so it is tested without a browser. A test that needs a real DOM
  (focus, keyboard, `querySelectorAll`) is named `*.dom.test.tsx`: it runs in happy-dom, mounted
  with `react-dom/client` `createRoot` and React's `act` (no Testing Library). The name is the
  only switch, no `// @vitest-environment` comments. Helpers that import vitest live in `apps/web/test/`, not `src/`.
  A test that opens the real router imports `router` at the top of the file too: its first load
  is slow and must not count in the first test's 5 s (B362)
  A test opens its page once: a loop over codes, statuses or ways that opens it again is `it.each`, one test per
  case. A slow first test on the Jobs page takes `beforeAll(() => openOnce(<JobsPage />))` (B516).
  A file that calls `loadPage` in many tests calls `shareSharedCode()` once at its top (B845)
  The router's memory history asks a leave check (`useBlocker`) only for push and replace, not for back:
  use `browserLikeHistory` of `test/estimate-page.fake.tsx`, and try Back in a real browser (B334)
  A timed-out test runs on, and two tests inside React's `act` at once break every later one:
  `test/steady-runner.ts` (the `dom` project's runner) stops it, so one timeout is one failure.
  Read that test, not the ones after it; no guard of your own is needed (B446)
  To test a limit, start next to it: each press draws the page again, and CI is about 5 times
  slower than a laptop
