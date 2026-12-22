# Acceptance: host the owner web on dev (B107)

Each line becomes one test with the same words. Tests are written before code. IDs `HW<n>`.

## Off by default

- [x] HW1. Given no `WEB_DIR`, when GET `/` and GET `/config.json`, then both answer the JSON 404
      as today

## Pages and files

- [x] HW2. Given a web folder, when GET `/`, then it answers 200 with `index.html`,
      `cache-control: no-cache` and a content security policy with `frame-ancestors 'none'`
- [x] HW3. Given a web folder, when GET `/jobs` (a page of the router), then it answers
      `index.html`
- [x] HW4. Given a web folder, when GET `/assets/index-abc123.js`, then it answers the file as
      JavaScript with `cache-control: public, max-age=31536000, immutable`
- [x] HW5. Given a web folder, when GET `/assets/missing.js`, then it answers 404, not
      `index.html`
- [x] HW6. Given a web folder with `favicon.svg`, when GET `/favicon.svg`, then it answers the file
      as SVG
- [x] HW7. Given a web folder, when GET a path that climbs out of it (`/../`, `%2e%2e`), then it
      never answers a file outside the folder
- [x] HW8. Given a web folder, when POST `/jobs`, then it answers 404
- [x] HW9. Given a web folder, when GET `/v1/nope`, `/auth/nope`, `/email/nope` and `/r/nope`,
      then each answers the API's own error (401 on `/v1` with no token, else 404), never the web
      page, and GET `/health` still answers `{"status":"ok"}`

## One address (B129)

- [x] HW19. Given PUBLIC_API_URL on another host, when a browser opens a page on the old host, then it
      answers 302 to the same path and query on PUBLIC_API_URL, `no-store`
- [x] HW20. Given the PUBLIC_API_URL host, or no PUBLIC_API_URL, when a browser opens a page, then it
      answers the page
- [x] HW21. Given the old host, when the API, `/config.json` or an asset is asked, or a page by
      something that is not a browser, then nothing redirects (phone apps and the deploy test)
- [x] HW22. Given a path that looks like another site (`//evil.example`), when a browser opens it on
      the old host, then the redirect stays on PUBLIC_API_URL

## Config for the web

- [x] HW10. Given APP_ENV dev, PUBLIC_API_URL, SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY and
      WEB_STAY_LOGGED_IN on, when GET `/config.json`, then it answers `no-store` JSON with exactly
      `EXPO_PUBLIC_APP_ENV`, `EXPO_PUBLIC_API_URL`, `EXPO_PUBLIC_SUPABASE_URL`,
      `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` and `EXPO_PUBLIC_WEB_STAY_LOGGED_IN: "on"`, which the
      shared app schema accepts
- [x] HW10b. Given no WEB_STAY_LOGGED_IN, when GET `/config.json`, then
      `EXPO_PUBLIC_WEB_STAY_LOGGED_IN` is `"off"` (on only after the GoTrue hand check, B163)
- [x] HW11. Given the web folder also has a `config.json` (the build's local one), when GET
      `/config.json`, then the API's answer is served, not the file
- [x] HW12. Given SUPABASE_SECRET_KEY is set, when GET `/config.json`, then the body never holds
      it, and a value that is not set is left out
- [x] HW13. Given the content security policy, when read, then `connect-src` allows self, the
      Supabase url and its `wss:` host

## Fail fast

- [x] HW14. Given no PUBLIC_API_URL, when GET `/config.json` through Cloud Run
      (`x-forwarded-proto: https`), then the API url is the page's own origin and the API still
      starts (a deploy that runs before the Terraform apply must not crash)
- [x] HW15. Given WEB_DIR pointing at a folder with no `index.html`, when the web host is made,
      then it throws naming WEB_DIR

## Infra drift

- [x] HW16. Given the API Dockerfile, when read, then it builds `@jovi/web` and sets
      `WEB_DIR=/app/web`
- [x] HW17. Given each Terraform env, when read, then the stack passes `SUPABASE_PUBLISHABLE_KEY`
      and dev sets `public_api_url` (existing drift tests stay green)

## Permissions

- [x] HW18. Given no token, when GET `/` or `/config.json`, then it answers (public, like the
      login page) and `/v1/*` still answers 401 without a token

## Out of scope

- Custom domain, CDN, staging and prod values, B203 storage, B57 hosted auth check
- Phone app code (its EAS values are settings, set outside the repo)
