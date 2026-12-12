# Standards for this spec

- `database/money-and-time`: money is integer `Cents`, never floats, round once
- `api/modules`: domain is pure, imports only `domain/` and `@jovi/shared`, door is `index.ts`
- `global/errors`: rules return `Result` with stable snake_case codes
- `testing/tdd`, `testing/test-types`: one test per acceptance line, same words; money code has
  100% branch coverage
- `global/coding-style`, `global/naming`, `global/comments`
