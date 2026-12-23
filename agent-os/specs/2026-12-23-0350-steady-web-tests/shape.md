# Shape: Steady web tests (B446)

## Scope

One web test passes 5 s on a busy machine and every test after it in the file fails too. It stops
pushes and CI (PR 768 `quality`: 1 timeout, 72 more failures). Tests, test helpers and
vitest/turbo config only: no product code, route or text change.

## Causes, measured (4 cores, vitest 5.1.2)

1. **Too many tests at once.** `turbo run test` starts all 6 packages together, and each vitest
   starts its own workers for all the cores. `pnpm test` fails on an idle machine:

   | `turbo run test --force`   | Time  | Result                          | Slowest `docs` / `pdf` test |
   | -------------------------- | ----- | ------------------------------- | --------------------------- |
   | 4 cores, today             | 184 s | 1 timeout, 11 after it          | -                           |
   | 4 cores, `--concurrency=2` | 181 s | passes                          | 1.6 s / 0.9 s               |
   | 2 cores, today             | 394 s | passes, slowest page test 2.2 s | 1.8 s / 1.9 s               |
   | 2 cores, `--concurrency=2` | 437 s | passes, slowest page test 1.1 s | 0.9 s / 0.7 s               |
   | 2 cores, `--concurrency=1` | 509 s | passes, slowest page test 1.0 s | 0.7 s / 0.6 s               |

   (One run each. The first 2-core run had other work on the two other cores.)
   Turbo's strict env mode also drops `VITEST_MAX_WORKERS`, so the usual way to ask for fewer
   workers does nothing without `TURBO_ENV_MODE=loose`
2. **One timeout fails the rest.** Vitest gives up on a test but its code runs on, still inside
   React's `act`, while `afterEach` unmounts and puts the real timers back. After that pages no
   longer draw. B409 fixed this in one file with `step()`; the other 74 `*.dom.test.*` files have no guard
3. **Two tests draw far more than they check.** Time alone:
   - `jobs-older` "Last 7 days with no `nextCursor`": 0.8 to 1.1 s. It draws 80 rows again on every
     press in the Filter jobs drawer; only the last answer needs 80. With the rows only in the
     filtered answer: about half
   - `jobs-page` "loaded older jobs, picked tech Dani" (the CI one): 0.35 s, 0.6 s with the whole
     suite. 40 rows for a check that needs a page two. With 3 rows: 0.13 to 0.15 s
4. **First load inside a test.** `setup-invite` loads the whole router in its first test (0.85 s,
   3 s under load), as B362 and B409 fixed for its neighbours
5. **Two real builds at once** (not a timeout, found here): `main.test.ts` and
   `css-variables.test.ts` each run `vite build`. Vite 8 refuses a second one in the same project:
   "Found another Vite build process". Failed 1 of 8 runs

Not a cause: finding elements (`querySelectorAll`, about 60 ms of the 80-row test). `session-owner`
loads the app's modules again per tab, that is what it tests: 1.3 s alone, 4.1 s under 16 loops, passes.
`set-up`, the export queue files, `pdf` and `docs` are under 2.4 s even under load: cause 1 only.

## Decisions

- `turbo.json`: `"concurrency": "2"` and `"globalPassThroughEnv": ["VITEST_MAX_WORKERS"]`. The root
  `dev` script gets `--concurrency=10`: turbo refuses 3 dev servers with 2 (tried). Setting it in
  `turbo.json`, not in the scripts, keeps `TURBO_CONCURRENCY=1` working and covers `verify:changed`.
  Cost: about 10% more time on 2 cores, none on 4
- `apps/web/test/steady-runner.ts`: a vitest runner (`test.runner`) for the `dom` project only. It
  wraps `act`: once a test is over, `act` called by its body throws, and the running one is
  waited for before `afterEach` (10 s at most, on the real `setTimeout`, so a stuck one can't hang
  the run). The test still fails with its own timeout. `AsyncLocalStorage` tells the body from the
  hooks. React's `then` must be called once only, so return a wrapper. Tried: with the limit forced to
  700 ms on `jobs-older` and `jobs-page`, 1 timeout failed 12 tests before; after, 2 timeouts fail 2
- The runner replaces `step()` of `job-type-tech-share.dom.test.tsx`: one guard, not two
- Trim the two tests of cause 3; `setup-invite` imports `router` at the top of the file
- Both build tests pass `--bypass-lock`: each already builds into its own temp folder
- No higher timeout, no retry, no skip, no changed check

## How "red" is shown

Two lines are new tests, red today: `steady-runner.test.ts` runs vitest on a small fixture whose first test
runs out of time (today 3 of the 4 tests after it fail too), and `turbo-config.test.mjs` reads `turbo.json`. The load
lines are not tests, they are runs. They fail today:

- `pnpm exec turbo run test --force` on an idle 4-core machine: 12 failures in `jobs-older`
- The web suite with 16 busy loops on 4 cores (each worker gets a fifth of a core): the same 12, 575 s

```bash
# from apps/web; the loops stop with the shell
(trap 'kill 0' EXIT; for i in $(seq 16); do node -e 'for(;;);' & done; npx vitest run)
```

## Results after the change

| Run                                        | Before              | After                               |
| ------------------------------------------ | ------------------- | ----------------------------------- |
| `turbo run test --force`, 4 cores, 3 times | 12 failures, 184 s  | all pass, 225, 176 and 180 s        |
| Web suite, 16 busy loops, first run        | 12 failures, 575 s  | 4 timeouts, 0 after them, 739 s     |
| Web suite, 16 busy loops, after more trims | -                   | all pass, 604 s                     |
| The two jobs files, limit 500 ms           | 1 timeout, 14 after | 6 timeouts, 0 after                 |
| The two jobs files, limit 250 ms, twice    | -                   | 18 and 26 timeouts, 0 after         |
| Both build tests together, 3 times         | failed 1 of 8       | all pass                            |

The first loop run found two slow tests in `jobs-older` (trimmed: the filter change test draws 2 rows,
not 40, and the 80 rows are drawn for one answer only) and two in the close job files, new from B321:
5.1 s then, 4.0 and 4.3 s in the next run. They are not trimmed: each goes through the whole form 3
to 5 times and every step is checked. They are the next to fail on a slower machine. The final code had one loop run,
not two: other work shared the machine.

The test of an `act` that never ends passed before the runner too. It keeps the runner's wait from hanging the run.
