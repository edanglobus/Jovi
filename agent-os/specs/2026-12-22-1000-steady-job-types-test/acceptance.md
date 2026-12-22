# Acceptance: Steady job types web test (B362)

No new test: these lines are checked by running the existing file. Numbers are in `shape.md`.

## Steady

- [x] Given 16 busy loops on 4 CPUs, when `job-types.dom.test.tsx` runs again and again, then all 34 tests pass each time
- [x] Given the same load, when the file runs, then no test takes more than 5 s and the timeout is still the default

## Same checks

- [x] Given the 34 tests before the change, when the change is made, then no test name, step or `expect` is changed, skipped or retried

## Out of scope

- The first load time of the router itself
- The other setup tests (`job-type-tech-share`, `setup-invite`, `set-up`)
