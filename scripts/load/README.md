# Load test (B180)

Spec: `agent-os/specs/2026-12-15-1110-load-test`. Target: `agent-os/product/scale-1000.md`
(75 requests/s, p95 under 300 ms, errors under 0.5%). Never a pilot business, so not dev
while the pilot runs there (B205).

## In GitHub

Actions, **Load test**, Run workflow:

- `mode`: `full` (1,000 users, steps of 25, 50, 75, 100, 150, 200 requests/s, 60 s each, ~8 min)
  or `smoke` (20 users, 5 requests/s for 20 s)
- `users`: seed size in `full` mode
- `base_url`: leave empty. Set, it tests that API instead and needs the GitHub environment `load`
  (secrets `LOAD_DATABASE_URL`, `LOAD_JWT_PRIVATE_KEY`, variables `LOAD_SUPABASE_URL`,
  `LOAD_JWT_KID`, `LOAD_ALLOW_REMOTE_SEED=dev`, `LOAD_ALLOWED_BASE_URLS`: the origins `base_url`
  may be; the seed refuses any other). No target trusts such a key yet (spec, Out of scope)

PRs that change `scripts/load/` run `smoke`. It fails on any 5xx, 401, 403 or 404 (the seed,
tokens or call mix is broken) or when its k6 phase takes 60 s or more.

## Reading the report

Job summary and the `load-report` artifact (report and k6 summary only, never keys or tokens):

- **Verdict**: pass or fail at the 75 requests/s step
- **Capacity**: the highest step with p95 under 300 ms and errors under 0.5%
- **p95 per call**: which call costs most
- **Where**: on the runner, API and Postgres share one machine. That number is a baseline for
  regressions, **not the cloud number**. The real capacity number needs the cloud environment

## By hand

Needs psql, a local Postgres superuser (`PGHOST`), k6 and `pnpm install`:

```bash
export PGHOST=/var/run/postgresql LOAD_OUT_DIR=/tmp/jovi-load LOAD_USERS=20
scripts/load/local-stack.sh db
LOAD_DATABASE_URL="postgres:///jovi_load?host=$PGHOST" SUPABASE_URL=http://127.0.0.1:54321 \
  node scripts/load/seed.mjs
scripts/load/local-stack.sh api
k6 run -e LOAD_MODE=smoke -e LOAD_PEOPLE_FILE=$LOAD_OUT_DIR/people.json \
  -e LOAD_SUMMARY_FILE=$PWD/k6-summary.json scripts/load/load.k6.js
LOAD_MODE=smoke node scripts/load/write-report.mjs k6-summary.json report.md
scripts/load/local-stack.sh down
```

`LOAD_OUT_DIR` holds the login password, the run's public key and `people.json` (tokens): keep it
out of the repo and never upload it.

## Files

| File               | What                                                                                   |
| ------------------ | -------------------------------------------------------------------------------------- |
| `seed-plan.mjs`    | Users, run id, random seed to businesses, people, customers, jobs (pure)               |
| `seed-sql.mjs`     | The plan as one SQL transaction that only adds rows (pure)                             |
| `target-guard.mjs` | Local database only, unless `LOAD_ALLOW_REMOTE_SEED=dev`; listed base urls only (pure) |
| `tokens.mjs`       | The run's ES256 key, its JWKS and one token per seeded user                            |
| `call-mix.mjs`     | Weighted calls per role and their requests (pure, k6 loads it)                         |
| `random.mjs`       | Seeded random numbers and uuids (pure, k6 loads it)                                    |
| `report.mjs`       | k6 summary to the Markdown report (pure)                                               |
| `seed.mjs`         | Guard, seed through psql, real token hook claims, tokens to `people.json`              |
| `local-stack.sh`   | Database and login role, key server and API, and stop                                  |
| `jwks-server.mjs`  | Serves the run's public key where the API looks for Supabase's                         |
| `load.k6.js`       | k6 scenarios `smoke` and `full`, tags each request by call and step                    |
| `write-report.mjs` | Writes `report.md` from the k6 summary                                                 |

The seed adds businesses named `Load test <run id> #<n>`; it never changes or deletes rows.
Businesses go through `identity.create_business` and done jobs through `ledger.record_job_close`;
jobs are inserted as they are because `create_job` refuses past times.
