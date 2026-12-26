# API Modules (hexagonal inside a modular monolith)

One API, split into closed modules. Inside, each module is a hexagon: business rules in the
middle, everything that talks to the outside world at the edge, behind ports. Why:
`agent-os/decisions/0007-hexagonal-modules.md`.

```
modules/jobs/
  index.ts                 the only door: createJobsModule(deps), public types, event names
  domain/                  pure rules and types: statuses, split math. No I/O, no framework
    job-status.ts
    job-status.test.ts
  application/             use cases (one per action) and the ports they need
    close-job.ts           closeJob(deps)(input): loads, calls domain, saves, publishes
    close-job.test.ts      tested with in-memory fakes of the ports
    ports.ts               JobsRepo, Clock... (interfaces only)
  adapters/
    http/jobs.routes.ts    mountRoute per contract route: call use case, map result
    db/jobs.repo.ts        Postgres implementation of JobsRepo (this module's schema only)
```

Dependency direction (checked by `pnpm boundaries`, and for SQL by `supabase/tests/module_tables.sql`):

```
adapters/http ─┐                    ┌─ adapters/db
               ├──> application ──> domain <── @jovi/shared
integrations ──┘     (ports.ts)
```

- `domain/` imports only `domain/` and `@jovi/shared`. Easy to test, no mocks needed
- `application/` imports `domain/` and declares ports. Never Hono, Supabase, a vendor SDK or an
  adapter. Gets everything through `deps`
- `adapters/` implement ports or drive use cases. Adapters never import each other
- `index.ts` wires adapters to use cases and is the only file other modules or `app.ts` import
- Vendors (SMS, push, payments) are shared ports in `src/integrations/<kind>/`, injected as deps
- Cross-module: call the other module's `index.ts`, or better, listen to its events
- Start small: a simple module may have only `domain/` and `adapters/`; add `application/` when a
  use case coordinates more than one step. Don't add layers for their own sake

## Middleware (generic, in `platform/http/`, no business rules)

Order on every request: `requestContext` (request id, trace, access log) → `auth` (verify the
Supabase JWT, load membership) → `mountRoute` (the contract's permission, input parse) → route →
use case.
Errors from anywhere end in the one error handler (`standards/global/errors.md`).

- Use the `new-api-module` skill to scaffold a module
- A module never reads another module's tables
