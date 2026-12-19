# Tasks: Cheap reads (B179)

Status: approved
Spec approved by: Edan (scale-1000.md, PR 238, derived by autopilot) on 2026-12-19

Approval note: every line traces to backlog B179 and `product/scale-1000.md` (row B179 and the
rule "never cache permissions, memberships or money"). Holding team 5 min in the app would break
that rule, so team gets ETag and 304 only (see `shape.md` Decisions).

- [x] 1. Spec: shape, acceptance, standards, references
- [x] 2. Red (`test-writer`): contract `revalidate` field and check (`route.test.ts`,
      `openapi.test.ts`); `platform/http` route tests (ETag, 304, no-store, errors); app tests
      for gzip and the permission lines (`app.test.ts`, identity and jobs route db tests); phone
      job types query options test; web job types and team hook tests. `pnpm contract`, stage
      `apps/api/openapi.yaml`
- [x] 3. Green: `revalidate` in `RouteContract` and OpenAPI builder; ETag and `Cache-Control`
      in `mountRoute`; `compress` in `createApp`; `HELD_READ_MS` in `@jovi/shared`;
      `staleTime` on the three job type queries
- [x] 4. Docs: `standards/api/http-contract.md` (when to mark `revalidate`, never on money or
      permission reads); `pnpm verify` green, reviews, retro, PR ready
