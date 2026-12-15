# Acceptance: Load test with k6 and a seed (B180)

Each line becomes one test with the same words. Tests are written before code. Unit tests run
with `node --test` in `pnpm test:scripts`; workflow lines are checked by the smoke run.

## Seed plan (`seed-plan.mjs`)

- [ ] Given 1,000 users and a fixed random seed, when the plan is made, then it has exactly 1,000 users in 150 to 300 businesses
- [ ] Given any plan, when each business is read, then it has exactly 1 owner and 2 to 6 techs
- [ ] Given the same users, run id and random seed, when the plan is made twice, then both plans are the same
- [ ] Given two different random seeds, when plans are made, then they differ
- [ ] Given a run id, when the plan is made, then every business is named `Load test <run id> #<n>` and every id is a new uuid used once
- [ ] Given a plan, when memberships, customers and jobs are read, then each points at a business and user of the same plan only
- [ ] Given a plan, when each tech is read, then they have jobs this month and last month in every job status of `jobStatuses` (`new`, `offered`, `accepted`, `on_the_way`, `arrived`, `done`, `canceled`)
- [ ] Given a plan, when job amounts and times are read, then amounts are whole cents above zero and times are UTC
- [ ] Given fewer than 3 users, more than 10,000 or a user count that is not a whole number, when the plan is made, then it is refused with the reason
- [ ] Given a plan, when job times are read, then no job's created or accepted time is after now
- [ ] Given two run ids, when plans are made, then each run's user phones are in its own block and no phone is in both

## Seed SQL (`seed-sql.mjs`)

- [ ] Given a plan, when it is written as SQL, then it is one transaction (begin, commit)
- [ ] Given a plan, when it is written as SQL, then it has no update, delete, truncate or drop
- [ ] Given a customer name with a quote in it, when it is written as SQL, then the value is quoted safely
- [ ] Given a done job whose tech share is not whole cents, when its money is split, then the tech share rounds toward zero like the API's split and the leftover cent goes to the business

## Target guard (`target-guard.mjs`)

- [ ] Given a database url on `localhost`, `127.0.0.1`, `::1` or a socket path, when checked, then it is allowed
- [ ] Given a database url on any other host and no `LOAD_ALLOW_REMOTE_SEED`, when checked, then it is refused and the message names the variable
- [ ] Given a remote database url and `LOAD_ALLOW_REMOTE_SEED=dev`, when checked, then it is allowed
- [ ] Given a remote database url and `LOAD_ALLOW_REMOTE_SEED` set to anything but `dev`, when checked, then it is refused
- [ ] Given a refused url with a password, when the message is read, then the password is not in it
- [ ] Given a url with `hostaddr=` or `service=`, or `PGHOSTADDR` or `PGSERVICE` set, when checked with no `LOAD_ALLOW_REMOTE_SEED=dev`, then it is refused (a test each)
- [ ] Given a `base_url` whose origin is in `LOAD_ALLOWED_BASE_URLS`, when checked, then it is allowed
- [ ] Given `LOAD_ALLOWED_BASE_URLS` unset or empty, when any `base_url` is checked, then it is refused and the message names the variable
- [ ] Given a `base_url` whose origin is not in the list, when checked, then it is refused before any request

## Tokens (`tokens.mjs`)

- [ ] Given a key pair made for the run, when a user's token is minted, then it is ES256 and verifies with the run's JWKS
- [ ] Given a user and their hook claims, when the token is minted, then it has `sub` the user id, `role` and `aud` `authenticated`, `iss` `<SUPABASE_URL>/auth/v1` and the hook's `businesses` claim
- [ ] Given a run length, when the token is minted, then it expires after the run length plus 10 minutes, not later
- [ ] Given the run's JWKS, when it is read, then it has the public key only (no `d`)

## Call mix (`call-mix.mjs`)

- [ ] Given a tech, when 10,000 calls are picked with a fixed seed, then only tech calls come out, each within 2 points of its weight
- [ ] Given an owner, when 10,000 calls are picked with a fixed seed, then only owner calls come out, each within 2 points of its weight
- [ ] Given the mix, when every call is checked against `apps/api/openapi.yaml`, then each method and path is a route there
- [ ] Given the mix, when weights are summed per role, then writes are at most 10% of calls (searches count as reads)
- [ ] Given a tech and a call with a job id, when the request is built, then the job id is one of that tech's seeded jobs
- [ ] Given an owner and a new job call, when the request is built, then the body uses the owner's business and one of its seeded customers and job types

## Report (`report.mjs`)

- [ ] Given a k6 summary at 75 requests/s with p95 250 ms and 0.2% errors, when the report is made, then it says pass and shows p95, error rate, requests/s and p95 per call
- [ ] Given a summary with p95 350 ms at 75 requests/s, when the report is made, then it says fail and names the p95 target
- [ ] Given a summary with 0.8% errors at 75 requests/s, when the report is made, then it says fail and names the error target
- [ ] Given a stepped run, when the report is made, then the capacity number is the highest step under 300 ms p95 and 0.5% errors
- [ ] Given a stepped run where no step meets the target, when the report is made, then capacity says "below the lowest step" with its rate
- [ ] Given any run, when the report is made, then it says where it ran (runner or base url host), the seed size and that a runner number is not the cloud number
- [ ] Given a full-mode summary with counts and only the workflow's `MODE=full`, when `write-report.mjs` runs, then each step's sent requests/s is its count over 60 s

## Workflow (`load-test.yml`, checked by the smoke run)

- [ ] Given a PR that changes `scripts/load/`, when CI runs, then the smoke run seeds 20 users on the runner's Postgres, runs k6 and its k6 phase ends in under 60 s
- [ ] Given the smoke run, when any call answers 5xx, 401, 403 or 404, then the job fails
- [ ] Given a manual run in `full` mode with no `base_url`, when it ends, then the report is in the job summary and the `load-report` artifact
- [ ] Given a manual run with a `base_url` and no `load` environment secrets, when it starts, then it fails with "base_url needs the load environment" before any request
- [ ] Given any run, when the artifact is read, then it has no private key and no token

## Permissions

- [ ] Given seeded users, when their hook claims are read, then each `businesses` claim names only businesses of this run's plan (`seed.test.mjs`: outside reported, inside passes)
- [ ] Given psql stops, when the seed says why, then it prints only the first line of psql's error
- [ ] Given a tech of business A, when any call is built, then no id in it belongs to business B

## Out of scope

- Running against hosted dev: it checks Supabase's own keys, so seeded users need real Supabase
  sessions (admin API). Later, with the cloud environment (B181 or the infra rows)
- The production capacity number (Cloud Run plus Supabase Micro) and any compute change: needs
  the cloud environment; Edan decides compute with that number (scale-1000.md, Money)
- Realtime connections, file uploads (B170), SMS login and the web app's calls
- Running the full test on a schedule or on every PR (manual only; smoke on its own PRs)
- Cleaning seeded rows from a remote database (ledger is append-only; seed businesses stay named).
  Cleanup of remote seeds by run id belongs to the later cloud-run row
- `LOAD_JWT_PRIVATE_KEY` rotation and ownership (production must never trust its `kid`): the
  later cloud-run row
- Measuring "no pooler or DB CPU limit hit" during a run: needs the cloud database, the later
  cloud-run row
- Setting required reviewers on the `load` environment (a repo setting; Edan sets it)
