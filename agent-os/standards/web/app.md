# Owner web app (apps/web)

ADR 0016: the owner web is its own React + Vite single page app. Owners only; techs use the phone.

- **Layout**: `src/routes/` holds thin TanStack Router routes (code-based, wired in
  `src/router.ts`), each rendering a page from a feature. `src/features/<f>/` has `index.ts`
  (the door), `pages/`, `components/`, `hooks/`, `api.ts`. `src/i18n/` holds every word
- **Config**: `src/config.ts` fetches `/config.json` once at startup (no cache) and checks it
  with `parseAppConfig` from `@jovi/shared`: the same names and schema as the phone app's
  `EXPO_PUBLIC_*` values, and refuses unknown keys. Pages read it with `getConfig()`. Bad or missing config shows the "can't start" page and logs the bad
  names, never values. Never read `import.meta.env` for settings: Vite bakes it into the build,
  and one build runs in every environment (`global/config.md`); a test fails on any
  `import.meta.env` in `src/`
- **`public/config.json`** is committed with safe local values (every url empty = off). Each
  deployed environment serves its own file in its place (B107). It is public: never a secret
- **Server data** through TanStack Query; the API decides, the web shows
- **Text** through `t()`. Words fit any service business
- **Styles** use the CSS variables in `src/styles/tokens.css` (`var(--color-accent)`), made from
  the `@jovi/shared` tokens by `pnpm --filter @jovi/web tokens`; a test fails when it is stale
  and on any raw hex color elsewhere in `src/`. Start/end, never left/right (RTL lint)
- **API calls** through `getApi()` (`src/api.ts`), the shared typed client. It carries the session
- **Session**: supabase-js with `storage: tabStorage` (the tab's `sessionStorage`), never
  `localStorage`; a closed tab signs out. Sign-in logic comes from `@jovi/shared` (`packages/shared/src/auth/`);
  only `features/auth/supabase-auth-client.ts` imports supabase-js
- **Owners only**: `AuthGate` shows "use the phone app" when no business gives `job.view_all`
  (`canUseOwnerWeb`, token claim, display only; the API checks every call)
- **Boundaries** (`pnpm boundaries`): no React Native, Expo or `@jovi/ui`; never import another
  app; features only through `index.ts`
- **Tests**: Vitest in node next to the code; pages checked with `renderToString`. Keep page
  logic in plain `.ts` files so it is tested without a browser. Helpers that import vitest live in `apps/web/test/`, not `src/`
