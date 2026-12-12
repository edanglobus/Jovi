# Standards for this spec

- `global/errors`: rules return `Result` with stable snake_case codes
- `global/reuse`: shared by app and API, so it lives in `@jovi/shared`, exported from `index.ts`
- `global/logging`: never log a phone (tests and errors carry no number)
- `security/input-and-data`: validate input at the edge with zod
- `testing/tdd`, `testing/test-types`: one test per acceptance line, same words
- `global/coding-style`, `global/naming`, `global/comments`
