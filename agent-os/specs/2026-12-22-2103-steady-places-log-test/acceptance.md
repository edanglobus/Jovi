# Acceptance: Steady business places log test (B414)

No new test: these lines are checked by the existing "Given Places answers 403" test.

- [x] Given a request id that holds "403", when Places answers 403, then the test passes
- [x] Given the typed text, vendor body, key or status in any other field, when the line is logged, then the test fails
- [x] Given anything but the request's own id in `requestId`, when the line is logged, then the test fails

## Out of scope

- The same mistake in other modules, listed in `shape.md`
