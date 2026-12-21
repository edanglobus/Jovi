# 0021 The API's Cloud Run service also serves the owner web

Status: accepted (decided by Claude under Edan's rule to decide small, reversible choices; B107)
Date: 2026-12-21

## Context

ADR 0016 made the owner web its own static app and left "where to host it" to the infra item.
The remembered web session (B118) keeps its refresh token in an HttpOnly `__Host-` cookie, so
the web must call `/auth/web-session/*` on its own origin. The API sends no CORS headers. The
web reads its settings from `/config.json` per environment, and every environment runs the same
build (ADR 0009).

## Decision

- The API image also holds the web build (`/app/web`, `WEB_DIR`). The API answers `/config.json`,
  the hashed `/assets/*`, root files and, for any other GET, `index.html`. Its own paths (`/v1`,
  `/auth`, `/email`, `/r`, `/health`, `/docs`, `/openapi.json`) never fall through to the web
- `/config.json` is built from the API's own checked config (no new names): `APP_ENV`,
  `PUBLIC_API_URL`, `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, and `WEB_STAY_LOGGED_IN` (off
  until the GoTrue hand check of B163 passed on that environment)
- No `WEB_DIR` (local dev, tests): nothing changes; Vite's dev server keeps its proxy

## Why not a separate host

- Bucket + CDN or Firebase Hosting: a second origin, so the API would need CORS and the cookie a
  proxy (Firebase's Cloud Run rewrite drops every cookie but `__session`)
- A second Cloud Run service with a proxy: a second image, deploy job and Terraform service, an
  extra hop, and `TRUSTED_PROXY_COUNT` would differ by path

## Consequences

- One image, one deploy, one URL per environment, $0 more. A web-only change ships a new image
  (the tag is the whole tree already)
- The web's content security policy is set by the API (`platform/http/web-host.ts`)
- Moving the web to a CDN later is a new ADR; the `/config.json` contract stays
