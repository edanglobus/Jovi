# Standards for this spec

- `global/errors`: expected bad input returns `Result` with the stable code `phone_invalid`
- `global/reuse`: shared by app and API, so it lives in `@jovi/shared` and is exported from its door
- `security/input-and-data`: every outside input is checked with zod at the edge
- `global/logging`: never log a phone; the error carries only the code, not the input
- `testing/tdd`, `testing/test-types`: one test per acceptance line, same words
- `global/coding-style`, `global/naming`, `global/comments`
