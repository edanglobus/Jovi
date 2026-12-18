# Acceptance: Shared tokens and web API client (B96)

Source: ADR 0016 (accepted by Edan 2026-12-14: "Tokens move out of [`@jovi/ui`] into
`@jovi/shared` so both apps read one source; the web turns them into CSS variables", "the typed
API client" shared), backlog row B96, B95 note on the RTL lint. Tests:
`packages/shared/src/tokens.test.ts`, `apps/web/src/styles/css-variables.test.ts`,
`apps/web/src/api.test.ts`, `scripts/rtl-lint.test.mjs`.

## Shared tokens

- [x] Given `@jovi/shared`, then it exports `colors`, `space`, `radius`, `textStyles` and `typography` with the Figma values of 2026-12-12 (each value pinned by the test)
- [x] Given `@jovi/ui`, then `colors`, `space`, `radius`, `textStyles` and `typography` are still exported, and are the same objects `@jovi/shared` exports (no second copy of a value)
- [x] Given the phone app and `@jovi/ui`, when typecheck, tests and the visual tests (CI `visual`) run, then they pass with no screenshot change

## Web CSS variables

- [x] Given the tokens, when `toCssVariables` runs, then each color, space and radius is one `--<group>-<kebab-name>: <value>` line under `:root`, numbers in `px`
- [x] Given a text style, when `toCssVariables` runs, then it gives `--text-<name>-font-size`, `-font-weight`, and `-line-height` and `-letter-spacing` only when the style has them; `--font-family` and `--font-mono` come from `typography`
- [x] Given the committed `apps/web/src/styles/tokens.css`, then it equals `toCssVariables` of the shared tokens exactly; a changed token fails this until `pnpm --filter @jovi/web tokens` is run
- [x] Given `pnpm --filter @jovi/web build`, then the built CSS holds `--color-accent` with the token's value
- [x] Given `apps/web/src`, then no file outside `styles/tokens.css` has a raw hex color

## Web API client

- [x] Given config with an API url, when the web client calls a route, then the browser `fetch` gets that url plus the route path, with `accept: application/json`
- [x] Given config with no API url, when the web client calls a route, then it answers `service_unavailable` and nothing is fetched
- [x] Given an idempotent route and no key, when the web client calls it, then `idempotency-key` is a new `crypto.randomUUID()`
- [x] Given no one signed in (before B97), when the web client calls a route, then no `authorization` header is sent
- [x] Given `getAccessToken` and `onUnauthorized`, when the API answers 401, then `onUnauthorized` gets the token that was sent
- [x] Given config loaded, when `getApi()` is read twice, then it is the same client; before config loaded, it throws

## RTL lint

- [x] Given a style object with `marginLeft` or `textAlign: "left"` in `apps/web`, when lint runs, then it fails with the start/end message; start/end styles pass

## Permissions

- None: no route, no data, no role check in this slice. The client sends whatever token B97 gives it; the API decides

## Out of scope

- Physical CSS properties in `.css` files, web fonts, components, layout: B99
- Log in and the session token: B97. Removing Expo web from mobile: B98
