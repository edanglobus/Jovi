# Acceptance: faster web job tests (B516)

- [x] Given the old and the new test files in the same busy run, then no changed file has a test of 3 s or more
- [x] Given a test that was split, then every check it had is in one of the new tests
- [x] Given the change, then no time limit is raised, no test is skipped and no production file changes

Part 2 (B845):

- [x] Given the old and the new `session-owner` and `web-session` tests, then each has the same tests and checks, and the
      slowest takes about half the time
- [x] Given a page load in these tests, then the page's own modules are still fresh

## Permissions

Nothing changes. The 403 and 404 tests keep every code, one test each.

## Out of scope

- The files listed under "Not in this spec" in `shape.md`
