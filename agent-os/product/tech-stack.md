# Tech Stack

## Phone app (owner + technician, iOS and Android)

- Expo SDK 58, React Native 0.88, React 19, Expo Router (file routes in `apps/mobile/src/app`)
- TanStack Query for server data
- React Native components in `packages/ui`, named like the Figma library

## Owner web (`apps/web`, ADR 0016)

- React 19 + Vite, single page app, TanStack Router and TanStack Query
- Plain CSS with CSS variables made from the shared tokens; no React Native
- Public settings read at startup from `/config.json` per environment (one build promoted)

## Shared by both apps

- `packages/shared`: API contract and typed client, business rules, constants, design tokens

## API

- TypeScript modular monolith on Hono (`apps/api`), Node 22
- zod for every input and for the shared API contract (`packages/shared`)
- Events with an outbox table, job queue on Postgres (pg-boss) when needed
- Ports and adapters for every vendor (email, SMS, push, WhatsApp, maps, payments, LLM)

## Data

- Supabase: Postgres, Auth (sessions minted by the API; login by email or username + password, ADR 0020), Realtime, Storage
- Passwords (optional): API-owned Argon2 hash in `identity`, not in Supabase (ADR 0013)
- Row Level Security on every table, keyed by `business_id`
- SQL migrations in `supabase/migrations`, applied only through CI (that CI job is not built yet)

## Vendors (behind adapters)

- Resend email (ADR 0020), Expo Push, Google Places. Later: SMS (V1), Meta WhatsApp Cloud API,
  Stripe, Claude

## Infra and tooling

- Docker image of the API on Google Cloud Run (us-east1). GitHub Actions with Workload Identity
  Federation, Artifact Registry, Secret Manager. EAS Build and EAS Update for the app
- pnpm workspaces + Turborepo, Biome (format + lint), dependency-cruiser (module boundaries),
  Vitest, Lefthook + commitlint (Conventional Commits), gitleaks, Dependabot
- Sentry for errors, structured JSON logs
- Terraform 1.17 for every cloud resource, one stack for dev, staging, prod (`infra/`)

DevOps plan: `reference/infrastructure.md`.
