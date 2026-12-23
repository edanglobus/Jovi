# Acceptance: Steady web tests (B446)

Numbers, causes and how to run each check: `shape.md`. "Test" lines become a test, "Run" lines
are checked by running the suite, with the result written in `shape.md`.

## One timeout is one failure

- [ ] Test: Given a page test that runs out of time inside `act`, when the tests after it run, then only that test fails, with its own timeout error
- [ ] Test: Given a page test whose `act` never ends, when it runs out of time, then the run still ends and only that test's failure says it timed out
- [ ] Run: Given `jobs-older` and `jobs-page` with `--testTimeout` set so low that some tests run out of time, when they run, then every failure is a timeout

## Under load

- [ ] Test: Given `turbo.json`, then at most 2 tasks run at once, `VITEST_MAX_WORKERS` reaches the tests, and `pnpm dev` still allows its 3 servers
- [ ] Run: Given an idle 4-core machine, when `pnpm exec turbo run test --force` runs 3 times, then all pass
- [ ] Run: Given 16 busy loops on 4 cores, when the whole web suite runs twice, then all tests pass with the default 5 s limit
- [ ] Run: Given two web builds started by tests at the same time, then both pass

## Same checks

- [ ] Given the tests before the change, when the change is made, then no test is removed, renamed, skipped or retried, no `expect` is weaker, and no timeout is higher

## Permissions

None: no product code changes.

## Out of scope

- Product speed: every row of the jobs table makes new `Intl` formatters on each draw (about a quarter of the 80-row test). Worth its own item
- A guard for `packages/ui` and the `node` tests: they don't share `act` between tests that way
- The speed of `session-owner` and `session-end`
