# Shape: Shared tokens and web API client (B96)

## Scope

ADR 0016 says both apps read one set of design tokens from `@jovi/shared`, the web turns them
into CSS variables, and the web talks to the API through the same typed client as the phone.
This slice does exactly that, with no screens and no change to how the phone app looks:

1. **Tokens move** from `packages/ui/src/tokens.ts` to `packages/shared/src/tokens.ts`, same
   names and values, exported from `@jovi/shared`. `@jovi/ui` re-exports them (its
   `tokens.ts` keeps only the re-export, so component imports stay as they are). `@jovi/ui`
   gets `@jovi/shared` as a workspace dependency
2. **Web CSS variables**: `apps/web/src/styles/css-variables.ts` turns the tokens into one
   `:root { ... }` block (`toCssVariables`). The output is committed as
   `apps/web/src/styles/tokens.css` (written by `pnpm --filter @jovi/web tokens`) and imported
   once in `main.tsx`. A test fails when the file and the tokens differ, like `openapi.yaml`
3. **Web API client**: `apps/web/src/api.ts` builds the client with `createApiClient` from
   `@jovi/shared`: base URL from `getConfig().EXPO_PUBLIC_API_URL`, the browser `fetch`,
   `crypto.randomUUID` for Idempotency-Key. No session yet (log in is B97), so the token is null
   and 401 does nothing; B97 passes its session in through the same options
4. **RTL lint** (B95 note): the `rtl-start-end.grit` Biome plugin also runs on `apps/web/**`, so
   React inline style objects there use start/end too

## Decisions (small, reversible, autopilot)

- **Variable names**: kebab-case of the token path: `--color-ink-muted`, `--space-md`,
  `--radius-full`, `--text-body-font-size`, `--text-body-line-height`,
  `--text-body-font-weight`, `--text-body-letter-spacing`, `--font-family`, `--font-mono`.
  Numbers get `px` (Figma values are px); weights stay unitless; a text style without a line
  height or letter spacing gets no variable for it
- **Committed CSS file plus a drift test** (not generated at build): plain CSS any page can use,
  visible in review, and no Vite plugin. Same pattern as `pnpm contract` and `openapi.yaml`
- **Shared tokens file is pure data** (no React Native types), so the web and API can import it.
  `fontWeight` stays the string `"400" | "500" | "600"` that React Native wants; CSS uses it as is
- **Web client lives at `src/api.ts`** (app wiring, like `src/config.ts`), not in a feature.
  Features call it from their `api.ts`. `getApi()` builds it once, after config loaded
- **Tokens only on web**: a test fails on a raw hex color in `apps/web/src` outside
  `styles/tokens.css`, the web version of `mobile/ui-and-design.md` "no raw colors"

## Routes

None (no API change, no contract change).

## Out of scope

- Physical CSS properties in `.css` files (`margin-left`): the grit rule reads JS only. B99
  brings the first real CSS; add a CSS rule there
- Web fonts (loading Geist on web), components, layout and states: B99
- Log in and the session the client sends: B97. Removing Expo web from mobile: B98
