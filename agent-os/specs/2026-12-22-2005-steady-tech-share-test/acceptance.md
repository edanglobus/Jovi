# Acceptance: Steady tech share web test (B409)

No new test: these lines are checked by running the existing file. Numbers are in `shape.md`.

## Steady

- [x] Given 16 busy loops on 4 CPUs, when `job-type-tech-share.dom.test.tsx` runs again and again, then all 26 tests pass each time
- [x] Given the same load, when the file runs, then no test takes more than 5 s and the timeout is still the default
- [x] Given a first test held past 5 s, when the file runs, then only that test fails

## Same checks

- [x] Given the 26 tests before the change, when the change is made, then no test name or `expect` is changed, skipped or retried

## Out of scope

- The first load time of the router itself
- The other tests that open the router
