---

name: new-api-module
description: Use to add a new business module or the first real code in an existing module of apps/api.
---

# New API module

1. Confirm the module is in `agent-os/product/architecture.md`. If not, add it there and to the
   `scope-enum` in `commitlint.config.mjs` (and maybe write an ADR)
2. Create `apps/api/src/modules/<m>/` with the layout in @agent-os/standards/api/modules.md
3. `index.ts`: one-line header, export a `create<M>Service(deps)` factory, public types and event
   names. Nothing else
4. Dependencies come in through `deps` (repo, event bus, clock, ports). No imports of other
   modules' internals
5. Tests first (`tdd` skill), against the service with fake deps
6. Routes in `<m>.routes.ts`, mounted in `src/app.ts` under `/v1/<m>`
7. Its tables go in a Postgres schema named `<m>` (`db-migration` skill)
8. `pnpm boundaries` must pass
