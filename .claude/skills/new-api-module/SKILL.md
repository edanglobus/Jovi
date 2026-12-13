---

name: new-api-module
description: Use to add a new business module or the first real code in an existing module of apps/api.
---

# New API module

1. Confirm the module is in `agent-os/product/architecture.md`. If not, add it there and to the
   `scope-enum` in `commitlint.config.mjs` (and maybe write an ADR)
2. Create `apps/api/src/modules/<m>/` with the layout in @agent-os/standards/api/modules.md
3. Start in `domain/`: pure rules and types, tests first (`tdd` skill). No I/O
4. `application/`: one file per use case plus `ports.ts`. Dependencies come in through `deps`
   (repo port, event bus, clock, integration ports). Test with in-memory fakes
5. Contract first: `packages/shared/src/contract/<m>.ts` with one `defineRoute` per route, spread
   into `apiRoutes`; `pnpm contract`. Then `adapters/http/<m>.routes.ts` exports
   `mount<M>Routes(app, deps)` that calls `mountRoute(app, contract, handler)` per route (the
   handler calls the use case and maps a failed `Result` to an `AppError`), and
   `adapters/db/<m>.repo.ts` (implements the repo port)
6. `index.ts`: one-line header, `create<M>Module(deps)` that wires adapters to use cases, public
   types and event names. Nothing else. Call `mount<M>Routes` in `src/app.ts`, below `auth`
7. Its tables go in a Postgres schema named `<m>` (`db-migration` skill)
8. Permission matrix rows this module owns: tests for the allowed role, a denied role and
   another business, then update @agent-os/standards/testing/permission-matrix.md
9. `pnpm boundaries` must pass
