# Jovi

Field service app for locksmith businesses. Owner and technicians in one app: create jobs,
dispatch, close with price and parts, automatic money split and balances, customer email.

## Quick start

```bash
nvm use               # Node 22
corepack enable       # pnpm
pnpm install
cp .env.example .env
pnpm local:db         # local Supabase in Docker, then: pnpm local:seed (demo owner and tech)
pnpm dev              # API on :8080 and the Expo app
pnpm verify           # lint, boundaries, types, tests
pnpm db:admin         # pgAdmin on :5050 for the local DB (supabase/pgadmin/README.md)
```

Run it on your computer and log in with a test phone: [agent-os/product/local-run.md](agent-os/product/local-run.md).

## Repo

| Path              | What                                                                |
| ----------------- | ------------------------------------------------------------------- |
| `apps/api`        | TypeScript API (Hono), modular monolith, Docker image for Cloud Run |
| `apps/mobile`     | Expo app (iOS, Android) for owners and techs                        |
| `apps/web`        | Owner web (React + Vite), billing lives here only (ADR 0016)        |
| `packages/shared` | Schemas, types, money helpers shared by app and API                 |
| `packages/ui`     | Design tokens and components (Figma names)                          |
| `supabase`        | Database migrations and tests                                       |
| `agent-os`        | Product docs, coding standards, specs, decisions, learnings         |
| `.claude`         | Agent hooks, skills, subagents, Agent OS commands                   |

## How we work

Spec first, test first, small PRs into a protected `main`. Start with [AGENTS.md](AGENTS.md) and
[agent-os/README.md](agent-os/README.md).

Agent OS by [Builder Methods](https://github.com/buildermethods/agent-os) (MIT) is vendored in
`.claude/commands/agent-os/` and extended in `agent-os/`.
