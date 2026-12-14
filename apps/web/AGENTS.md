# Owner web (apps/web)

React + Vite single page app for owners (ADR 0016). Techs use the phone app. Never import from
`apps/mobile` or `@jovi/ui` (React Native); share through `@jovi/shared`.

## Layout

- `src/routes/`: thin TanStack Router routes, wired in `src/router.ts`. A route renders a page
  from a feature, nothing more
- `src/features/<f>/`: pages, components, hooks, API calls of one feature. `index.ts` is the door
- `src/config.ts`: reads `/config.json` at startup (never `import.meta.env` for settings)
- `src/api.ts`: `getApi()`, the typed API client (`createApiClient` from `@jovi/shared`)
- `src/styles/tokens.css`: CSS variables from the shared tokens. Written, never edited
- `src/i18n/`: every word on screen, `t("key")`
- Standard: `@agent-os/standards/web/app.md`

## Commands

```bash
pnpm --filter @jovi/web dev        # http://localhost:5173, reads public/config.json
pnpm --filter @jovi/web build      # static files in dist/, config.json included
pnpm --filter @jovi/web typecheck
pnpm --filter @jovi/web test       # vitest in node
pnpm --filter @jovi/web tokens     # rewrite src/styles/tokens.css after a token change
```
