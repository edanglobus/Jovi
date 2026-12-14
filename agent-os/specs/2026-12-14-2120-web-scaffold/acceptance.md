# Acceptance: Owner web scaffold (B95)

Source: ADR 0016 (accepted by Edan 2026-12-14), backlog row B95, `standards/global/config.md`
("Web: `apps/web/src/config.ts`, reading `/config.json` at startup ... B95 adds its schema to the
drift test"). Tests: `apps/web/src/config.test.ts`, `src/start.test.ts`, `src/i18n/index.test.ts`,
`src/features/start/pages/start-pages.test.tsx`.

## Config (ADR 0016, config.md)

- [x] Given a `/config.json` with valid values, when the web starts, then config is read once with the same schema and names as the phone app and the app renders
- [x] Given `/config.json` is missing, not JSON or not an object, when the web starts, then it fails fast with one message that says config.json is not valid, and the page shows the "can't start" text
- [x] Given a `/config.json` with a bad value, when the web starts, then the message names the variable but never its value
- [x] Given a deployed `EXPO_PUBLIC_APP_ENV` with a plain http url, when the web starts, then it fails (tokens never go over http)
- [x] Given the committed `public/config.json`, then its keys are exactly the app config keys, `EXPO_PUBLIC_APP_ENV` is local and no value is set that turns a feature on or points at a server
- [x] Given config.json is fetched, then it is fetched without cache, so a new value shows on the next load
- [x] Given a `/config.json` with a key the web does not know, when the web starts, then it fails and names the key, never its value (the file is public, so a stray secret must not pass quietly)
- [x] Given config loaded, when a page reads it, then it gets the same values without a second fetch
- [x] Given the web source, then nothing reads `import.meta.env` (settings come only from config.json)

## Text (constants-and-text.md)

- [x] Given the web's English text, then every key has a non-empty word and `t()` answers it; a wrong key fails typecheck
- [x] Given the start page and the can't start page, when they render, then their words come from `t()`

## Build and rules (ADR 0016)

- [x] Given `pnpm build`, then `apps/web` builds to static files with `index.html` and `config.json`
- [x] Given `pnpm boundaries`, then web code may not import React Native, Expo, `@jovi/ui` or another app, and features only through `index.ts` (rules exist; the scaffold passes them)
- [x] Given `pnpm structure`, then `apps/web/src/routes/` holds routes only

## Out of scope

- Tokens, CSS variables and the browser API client: B96. Log in: B97. Layout and states: B99
- Hosting and per-environment `config.json`: B107
