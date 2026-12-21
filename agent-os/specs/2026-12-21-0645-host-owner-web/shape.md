# Shape: host the owner web on dev (B107)

## What

The owner web (`apps/web`, ADR 0016) gets a public address on dev. Same build in every
environment (ADR 0009), settings from `/config.json` per environment, and the remembered session
cookie (B118) on the web's own origin.

## Decision: the API image serves the web (ADR 0021)

The API's Cloud Run service also serves the built web files. Why:

- **Same origin for free.** `/v1`, `/auth/web-session/*` and the web live on one host, so the
  `__Host-` cookie works (B118) and the API needs no CORS. A separate web host would need a proxy
  in front of the API (a second hop, `TRUSTED_PROXY_COUNT` changes, more cost)
- **Build once, promote.** The image is already tagged by the git tree and promoted dev ->
  staging -> prod. The web build rides in the same image, so no second registry image, deploy
  job or Terraform service
- **12-factor config.** `/config.json` is made by the API from its own checked config at startup
  from its own names: `APP_ENV`, `PUBLIC_API_URL`, `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, and one new name,
  `WEB_STAY_LOGGED_IN` (default `off`): this origin serves `/auth/web-session`, but B163 asks for
  the GoTrue hand check on the hosted project before the box shows
- **$0 more.** One service, scales to zero

Trade-offs: a web-only change ships a new API image (it does today anyway: the tag is the whole
tree). Moving the web to a bucket + CDN later is one ADR and the same `/config.json` contract.

## Contract

Only when `WEB_DIR` is set (the image sets it to `/app/web`; local dev and tests leave it unset,
so nothing changes there):

| Method   | Path                         | Answer                                                         |
| -------- | ---------------------------- | -------------------------------------------------------------- |
| GET/HEAD | `/config.json`               | 200 JSON, the web's public settings, `cache-control: no-store` |
| GET/HEAD | `/assets/<file>`             | 200 file, `public, max-age=31536000, immutable`; missing: 404  |
| GET/HEAD | `/<file>` in the folder root | 200 file (favicon), `public, max-age=3600`                     |
| GET/HEAD | any other path               | 200 `index.html` (the router picks the page), `no-cache`       |

Never the web: `/v1/*`, `/auth/*`, `/email/*`, `/r/*`, `/health`, `/docs`, `/openapi.json`
(their own answers and JSON 404 stay). Other methods: 404. A path that leaves the folder: 404.

HTML answers carry a content security policy (scripts and styles from self, connect to self and
the Supabase host incl. `wss:`, images from self, data, blob and Supabase), `frame-ancestors
'none'`, `nosniff`, `referrer-policy: strict-origin-when-cross-origin`.

Config checks (fail fast at startup):

- No `PUBLIC_API_URL`: `/config.json` names the page's own origin (same origin anyway), so a
  deploy that lands before its Terraform apply still starts (first dev deploy, 2026-12-21)
- `WEB_DIR` without an `index.html` stops startup naming `WEB_DIR`

## Infra

- `apps/api/Dockerfile` builds `@jovi/web` and copies `dist` to `/app/web`, `ENV WEB_DIR=/app/web`
- Deploy smoke test also checks `/` is HTML and `/config.json` parses (image build and env deploy)
- Terraform: `SUPABASE_PUBLISHABLE_KEY` joins the API env (public, per env, in `envs/<env>.tfvars`
  as `supabase_publishable_key`), dev sets `public_api_url` and `site_url` to the API's URL
- Phone (no code): EAS environments `development` and `preview` get `EXPO_PUBLIC_API_URL` and
  the dev Supabase values (`infra/README.md` "App builds")

## Not in this item

- A custom domain (step 2 of the pilot to-do), CDN, staging/prod values (they join with those envs)
- `STORAGE_PROVIDER=supabase` on dev (B203), the hosted auth check (B57)
