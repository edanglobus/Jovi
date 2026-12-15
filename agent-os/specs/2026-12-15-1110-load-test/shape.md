# Shape: Load test with k6 and a seed (B180)

Source: `agent-os/product/scale-1000.md` (Edan, 2026-12-15). Target there: 1,000 users in about
150-300 businesses, 75 requests/s (5x burst of ~15/s), p95 under 300 ms, errors under 0.5%.
Rule there: load tests run against local or dev only, never against a pilot business.

## Scope

A manual GitHub workflow that seeds 1,000 users across businesses, runs k6 with the real mix of
tech and owner calls, and writes a report: p95, error rate, requests/s, p95 per call, pass or
fail against the target, and the capacity number (highest tested rate that still meets the
target). A smoke mode runs on PRs that change the load test, k6 phase under a minute.

No API route, contract or migration changes. No production code in `apps/`.

## Where it runs

No cloud environment exists yet, so the default target is a local stack inside the GitHub runner:

1. Postgres from the runner (same setup as the `db` job in `ci.yml`): fresh database,
   `scripts/db/supabase-stub.sql` (read only, B176 owns `scripts/db/`), every migration in order
2. A login role that is a member of `jovi_api` only (same as `startTestDb`), as `DATABASE_URL`
3. A tiny key server (`jwks-server.mjs`) serving a public key made for this run at
   `/auth/v1/.well-known/jwks.json`; the API's `SUPABASE_URL` points at it. The API code is
   unchanged: it checks tokens exactly as in production (ES256, issuer, audience)
4. The API built (`pnpm --filter @jovi/api build`, `node dist/server.js`), `APP_ENV=local`, all
   vendors on fakes, `TRUSTED_PROXY_COUNT=0`, a random `LIMITS_HMAC_SECRET` for the run
5. Seed, mint tokens, run k6 (`grafana/setup-k6-action`, open source k6, no k6 cloud)

The private key and the tokens are made per run, live only in the runner, and are never
uploaded as artifacts or printed.

**The capacity number is for the runner** (API and Postgres share one 4 vCPU runner). It shows
regressions and the cost of each call, not the number for Cloud Run plus Supabase Micro. The
report says where it ran. The real production number waits for the cloud environment.

### Optional `base_url` (for later)

Workflow input `base_url`. When set, the workflow skips the local stack and needs the GitHub
environment `load` with `LOAD_DATABASE_URL` (seed target) and `LOAD_JWT_PRIVATE_KEY` (a key that
target API trusts). Missing: fail fast with "base_url needs the load environment" before any
request. Today no target trusts such a key: hosted dev checks Supabase's own keys (Out of scope).
`base_url` is free text, so the seed refuses it unless its origin is in the environment variable
`LOAD_ALLOWED_BASE_URLS` (unset: every `base_url` is refused). The `load` environment should
require reviewers, so no one runs it alone (Edan sets that with the cloud environment).

### Data safety

- The seed refuses a non-local database host unless `LOAD_ALLOW_REMOTE_SEED=dev` is set. Local:
  `localhost`, `127.0.0.1`, `::1`, a socket path. `hostaddr=` or `service=` in the url, or
  `PGHOSTADDR` or `PGSERVICE` set, count as remote (they can send psql anywhere)
- Each run's users get their own phone block (`+1555` and 3 digits from the run id), so a second
  run on the same database does not clash on `users_phone_live`. Up to 10,000 users a run
- The seed only adds rows: its own new businesses named `Load test <run id> #<n>`, their users,
  memberships, customers and jobs. No update, no delete, no read of other businesses
- Tokens are minted only for seeded users, with the `businesses` claim from
  `identity.custom_access_token_hook` (the real hook), so every call can reach seeded businesses
  only; the API's own checks enforce it
- The workflow refuses to start k6 when a `base_url` comes without the `load` environment

## Files (`scripts/load/`, repo tooling; no new top-level folder)

| File               | What                                                                                     |
| ------------------ | ---------------------------------------------------------------------------------------- |
| `seed-plan.mjs`    | Pure: `{ users, runId, randomSeed }` to businesses, users, memberships, customers, jobs  |
| `seed-sql.mjs`     | Pure: plan to one SQL transaction (adds only); the workflow pipes it to `psql`           |
| `target-guard.mjs` | Pure: is this database url allowed                                                       |
| `tokens.mjs`       | Makes the run's ES256 key pair, JWKS, and one token per seeded user (node `crypto` only) |
| `jwks-server.mjs`  | Serves the run's JWKS for the local API                                                  |
| `call-mix.mjs`     | Pure, no Node imports (k6 loads it too): weighted calls per role, picks, builds requests |
| `load.k6.js`       | k6 script: `smoke` and `full` scenarios, tags each request with its call name and step   |
| `report.mjs`       | Pure: k6 summary JSON to a Markdown report, verdict and capacity number                  |
| `*.test.mjs`       | `node --test`, run by `pnpm test:scripts` (glob widened to `scripts/load/*.test.mjs`)    |
| `README.md`        | How to run locally and in the workflow, how to read the report                           |

Workflow: `.github/workflows/load-test.yml`. `workflow_dispatch` (inputs `mode` smoke or full,
`users` 1000, `base_url` empty) and `pull_request` on `scripts/load/**` and the workflow file
(smoke). Report goes to the job summary and a `load-report` artifact (report and k6 summary
only). Not added to `ci.yml` (B176 is changing it).

## Seed shape (1,000 users)

- Business size: 1 owner and 2 to 6 techs (pilot has 2-3; bigger ones make the board heavy).
  About 220 businesses for 1,000 users, inside 150-300
- Per business: 30 customers; per tech about 40 jobs across this month and last month, in a mix
  of every `jobStatuses` value (`new` to `done`, `canceled`); done jobs are closed through
  the same SQL close path so the ledger and its sums are real. Times UTC, money integer cents
- Seeded through the same SQL functions the API uses where one exists, so triggers and the
  ledger hold; plain inserts only for `auth.users` (as Supabase Auth does)

## Call mix (first guess from the app's screens and refresh timers; tune with real logs later)

Users are about 78% techs, 22% owners; each virtual user calls as its role.

| Tech call                   | Weight | Owner call                  | Weight |
| --------------------------- | -----: | --------------------------- | -----: |
| GET `/v1/my-schedule`       |     40 | GET `/v1/board`             |     30 |
| GET `/v1/notifications`     |     20 | GET `/v1/calendar`          |     20 |
| GET `/v1/jobs/{jobId}/work` |     15 | GET `/v1/insights/month`    |     10 |
| GET `/v1/balances`          |     10 | GET `/v1/balances`          |     10 |
| GET `/v1/availability`      |      5 | GET `/v1/notifications`     |     10 |
| POST `/v1/jobs/search`      |      5 | POST `/v1/customers/search` |      5 |
| PUT `/v1/availability`      |      5 | POST `/v1/jobs/search`      |      5 |
|                             |        | POST `/v1/jobs` (new job)   |      5 |
|                             |        | GET `/v1/members`           |      5 |

Writes stay at or under 10% of calls. A search (`POST .../search`) only reads, so it counts as a
read.

## Modes

| Mode    | Seed     | Load                                                                   | Limit           |
| ------- | -------- | ---------------------------------------------------------------------- | --------------- |
| `smoke` | 20 users | 5 requests/s for 20 s                                                  | k6 phase < 60 s |
| `full`  | 1,000    | steps of 25, 50, 75, 100, 150, 200 requests/s, 60 s each, 10 s warm-up | ~8 min          |

Capacity number: the highest step whose p95 is under 300 ms and errors under 0.5%. Verdict
pass when the 75 requests/s step meets both. The smoke run fails on any 5xx, 401, 403 or 404
(each means the seed, tokens or mix is broken).

## Decisions taken here (technical, no product question)

- **Baseline only (decided 2026-12-15)**: the number from the runner is a baseline for
  regressions and the cost of each call, never the capacity number. The real capacity number
  (Cloud Run plus Supabase Micro) waits for the cloud environment, as a later backlog row
  (proposed in the PR; the run adds it). The report says so on every runner run

- Key server instead of `supabase start`: seconds instead of minutes, and the API's token check
  stays the production code path
- Lives in `scripts/load/` so no top-level folder change; `folder-structure.md` names it
- Runner capacity is labeled as such; the cloud number is a later run with `base_url`
- Seed path (found while building): `identity.create_business` makes each business, its roles
  and the owner's membership; techs' memberships, job types, customers and jobs are plain
  inserts (jobs as they are: `create_job` refuses past times, and last month needs them);
  offered jobs get their `dispatch.job_offers` row; done jobs' ledger rows come from
  `ledger.record_job_close` as each tech, the function `close_job` calls. Triggers (audit, job
  numbers, status events) run as usual. The owner's plan membership id is not used (the
  function makes its own)
- Extra files beside the table above: `random.mjs` (seeded numbers and uuids, shared by plan and
  k6), `seed.mjs` (guard, psql, hook claims, tokens), `local-stack.sh` (database, login role,
  key server, API), `write-report.mjs`. The `base_url` job also needs the variable
  `LOAD_SUPABASE_URL` (token issuer of that target)
