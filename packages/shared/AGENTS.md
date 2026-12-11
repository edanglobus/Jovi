# @jovi/shared

Code used by both the app and the API: zod schemas, API contract types, money and time helpers,
permissions. No React, no Node-only APIs, no I/O.

- Import only from `@jovi/shared`. Export new things through `src/index.ts`
- Everything here has tests. Money and permission code: every branch tested
- Standards: `@agent-os/standards/database/money-and-time.md`, `@agent-os/standards/global/reuse.md`
