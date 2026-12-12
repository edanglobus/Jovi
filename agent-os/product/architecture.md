# Architecture

A modular monolith: one API, split into closed modules with clear doors. Simple to run now, and
any module can move to its own service later without rewriting the rest.

## Repo map

```
apps/
  api/                 Hono API (one Docker image on Cloud Run)
    src/platform/      Generic plumbing: config, logger, events, http. Knows no business rules
    src/modules/<m>/   One folder per business module. index.ts is the only door
    src/integrations/<vendor-kind>/   Port + adapters + fake. index.ts is the only door
  mobile/              Expo app (iOS, Android, owner web)
    src/app/           Routes only (Expo Router). Thin: they compose features
    src/features/<f>/  Screens, hooks and API calls for one feature. index.ts is the door
packages/
  shared/              zod schemas, API contract types, money and time helpers, permissions
  ui/                  Design tokens + components, names match Figma
supabase/migrations/   SQL migrations (one schema per module)
agent-os/              Product, standards, specs, decisions, learnings
```

## Modules

| Module    | Owns                                       | Publishes                               |
| --------- | ------------------------------------------ | --------------------------------------- |
| identity  | businesses, users, roles, permissions      | TechnicianAdded                         |
| customers | customers, addresses, history              | CustomerCreated                         |
| jobs      | create, status, close                      | JobCreated, JobStatusChanged, JobClosed |
| dispatch  | offers to techs, accept, fallback          | JobAccepted, OfferExpired               |
| ledger    | split, balances, settlements (append-only) | SettlementClosed                        |
| messaging | push, SMS, WhatsApp, templates             | MessageDelivered                        |
| analytics | monthly totals, insights, export           | nothing (listens only)                  |

## Rules (checked by `pnpm boundaries`)

- A module owns its tables (its own Postgres schema). No other module reads them.
- Modules talk through another module's `index.ts` or through domain events. Nothing else.
- Business code depends on ports (interfaces), never on a vendor SDK.
- `platform/` never imports a module. Packages never import apps. Apps never import each other.
- All business logic lives in the API. The app never writes to the DB directly.

## Flow of one action

```
App -> HTTP /v1/... -> route (validate with zod, check permission)
    -> module service -> DB write + outbox event (same transaction)
    -> event bus -> listeners in other modules (ledger, messaging, analytics)
```

Errors and logs: every request gets a `requestId` and a request logger; one error handler maps
errors to `{ error: { code, message, requestId } }`, logs them and reports 5xx to Sentry. See
`standards/global/errors.md` and `logging.md`.

Example: `JobClosed` makes ledger write the split, messaging send the receipt and review request,
and analytics update the month. A new feature is a new listener, not a change to jobs.
