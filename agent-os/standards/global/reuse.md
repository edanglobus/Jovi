# Reuse

- Search before you write: `@jovi/shared`, `@jovi/ui`, `apps/api/src/platform`, the module itself
- Rule of three: copy once is fine, the third time make it shared
- Where shared code goes:
  - Used by app and API (schemas, money, time, permissions) -> `packages/shared`
  - Design tokens -> `packages/shared` (both apps read them)
  - React Native UI pieces -> `packages/ui` (`@jovi/ui`); web UI pieces -> `packages/ui/src/web`
    (`@jovi/ui/web`). Vendor UI (shadcn, Base UI, Lucide, TanStack Table) only there (lint fence)
  - API plumbing with no business meaning (db, events, http, logger) -> `apps/api/src/platform`
  - Used inside one module only -> stays in that module
- Never share by importing another module's internals. Move the code down a level instead
- Shared code has tests and a one-line comment saying what it is for
- Don't build "maybe later" abstractions. Reuse what exists, generalize when the second use arrives
