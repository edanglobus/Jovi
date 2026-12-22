# Shape: Browser test on promotion PRs (B384)

Edan asked for it on 2026-12-22, so `develop` never gets a web that owners can't use. A real
browser logs in as an owner, creates a job, reloads, and finds it in the job list.

- **When**: every PR into `develop`. Feature PRs skip it and stay fast; the label `browser-test`
  runs it there too. By hand: build api and web, then `pnpm e2e:web`
- **What runs**: the built API serving the built web, like on Cloud Run, and Postgres with every migration
  (`scripts/load/local-stack.sh`). Vendors are the API's fakes
- **Supabase Auth is a stand-in** (`scripts/e2e/auth-server.mjs`): only the calls a password log
  in makes. Tokens are signed and hold the claims our real token hook makes. The real Supabase
  Auth is tested after each deploy to dev (B383)
- **Playwright** is the pinned one in `packages/ui`, like `scripts/perf`
- **No secret, no real person**: every key and password is random per run. A failed run keeps a
  screenshot and the API log for 7 days
- The API refuses a `PUBLIC_API_URL` without https, so the test adds the local url to `/config.json`
