# Acceptance: Owner web scaffold (B95)

Source: ADR 0016 (accepted by Edan 2026-12-14), backlog row B95, `standards/global/config.md`
("Web: `apps/web/src/config.ts`, reading `/config.json` at startup ... B95 adds its schema to the
drift test"). Tests: `apps/web/src/config.test.ts`, `src/i18n/index.test.ts`, `src/start.test.tsx`.

## Config (ADR 0016, config.md)

- [ ] Given a `/config.json` with valid values, when the web starts, then config is read once with the same schema and names as the phone app and the app renders
- [ ] Given `/config.json` is missing, not JSON or not an object, when the web starts, then it fails fast with one message that says config.json is not valid, and the page shows the "can't start" text
- [ ] Given a `/config.json` with a bad value, when the web starts, then the message names the variable but never its value
- [ ] Given a deployed `EXPO_PUBLIC_APP_ENV` with a plain http url, when the web starts, then it fails (tokens never go over http)
- [ ] Given the committed `public/config.json`, then its keys are exactly the app config keys, `EXPO_PUBLIC_APP_ENV` is local and no value is set that turns a feature on or points at a server
- [ ] Given config.json is fetched, then it is fetched without cache, so a new value shows on the next load

## Text (constants-and-text.md)

- [ ] Given the web's English text, then every key has a non-empty word and `t()` answers it; a wrong key fails typecheck
- [ ] Given the start page and the can't start page, when they render, then their words come from `t()`

## Build and rules (ADR 0016)

- [ ] Given `pnpm build`, then `apps/web` builds to static files with `index.html` and `config.json`
- [ ] Given `pnpm boundaries`, then web code may not import React Native, Expo, `@jovi/ui` or another app, and features only through `index.ts` (rules exist; the scaffold passes them)
- [ ] Given `pnpm structure`, then `apps/web/src/routes/` holds routes only

## Out of scope

- Tokens, CSS variables and the browser API client: B96. Log in: B97. Layout and states: B99
- Hosting and per-environment `config.json`: B107
