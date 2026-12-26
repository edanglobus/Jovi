# Shape: test(web): the slow job tests keep far from the time limit [b516]

Backlog row B516, the part #896 left: other web tests took 3 to 5 s of the 5 s limit on a busy machine. Tests only: no
production code, no limit raised, no check gone.

## Why they were slow

Measured over the whole `apps/web` suite, on a quiet and a busy machine, and in the logs of recent CI runs:

- **Many page openings in one test** (nearly all of them): a loop over error codes, statuses or ways to close. Each
  opening costs about 0.1 to 0.3 s alone, and up to ten times that under load
- **The first opening in a file** runs cold code and takes about twice as long. It counted in the first test's time

Not a cause here: typing (each field is set in one go) and waits (the clock is a fake one).

## What changes

- One case, one test (`it.each`), or a split where a test told two stories. Method of #896
- `openOnce` in `apps/web/test/jobs-page.fake.tsx`: opens the Jobs page once in `beforeAll`, as B362 does for the first
  load of `router`. It moves that cold time out of the first test; it does not make it go away

## Decisions (Autopilot default, Edan can change)

- Same cause, same fix in the tests of Insights, Team, Customers and invoices that share the job panel or its load
- In `invoice-guards`, "each refusal has its own words" compared words across cases. Each case now checks its own
  line by its words, and one test checks that the lines differ

## Times

Old and new files side by side in the same run, 12 workers on 4 cores, twice (26 of the 29 changed files, 637 tests
before, 747 after). The other three got only `openOnce`:

|                          | Old   | New   |
| ------------------------ | ----- | ----- |
| Slowest test             | 4.8 s | 2.9 s |
| Test times of 3 s and up | 17    | 0     |
| Test times over 2.5 s    | 32    | 6     |

The rows count both runs. Per test times are in the PR.

## Not in this spec

- Tests with a limit of their own: `session-end`, `lazy-page` and the ones that run a real build
- Tests of pull requests that are open now: `appearance-page` (#1026), `job-type-questions` (#1023), Today (#1025)
- `auth/session-owner`, `auth/web-session` and the `api.test.ts` files (Team, Calendar): they load modules again in the
  test. With three times more workers than cores some still time out

## Touches

`apps/web/src/features` (tests only), `apps/web/test/jobs-page.fake.tsx`, `agent-os/standards/web/app.md`. No DB tables.
