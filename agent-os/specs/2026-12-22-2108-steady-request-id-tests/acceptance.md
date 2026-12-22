# Acceptance: Steady request id tests (B418)

The first line is checked by the six tests named in `shape.md`, all three by
`apps/api/src/platform/testing/error-text.test.ts`.

- [x] Given an answer whose request id holds a refused number, when its text is read, then the number is not in it
- [x] Given a value in any other field, when the text is read, then it is still there
- [x] Given a request id that is not exactly the one sent, when the text is read, then it throws
