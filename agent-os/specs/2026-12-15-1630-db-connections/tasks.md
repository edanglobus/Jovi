# Tasks: DB connection pool limits and the transaction pooler (B175)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-15

Every line traces to backlog row B175, `product/scale-1000.md`, product spec 8 and the
env-config spec (B53). No new product decision.

- [x] 1. Save spec documentation
- [x] 2. Failing tests (red): config (`DB_MAX_CONNECTIONS`, pooler mode, summary), `postgresOptions`,
      Terraform pooler budget, `insideTransaction` (fake and real db), `outsideTransaction`, createApp wraps ports
- [x] 3. Config field and `.env.example`; `postgresOptions` and `insideTransaction` in `platform/db.ts`;
      `server.ts` passes the pool size and warns on a non-transaction pooler (green)
- [x] 4. `platform/outside-transaction.ts`; `createApp` wraps push, SMS, maps, storage, session minter;
      fix any call the suite finds inside a transaction
- [x] 5. Terraform: `api.db_max_connections` (default 5, validation 1-50) to env `DB_MAX_CONNECTIONS`;
      `fmt`, `validate`
- [x] 6. Docs: `infra/README.md` (API url is the transaction pooler 6543, migrations stay on 5432,
      pool budget), ADR 0014 consequence line, `apps/api/AGENTS.md` and `standards/api/integrations.md`
      (never call a port inside `asCaller`/`asSystem`)
- [ ] 7. `pnpm verify` green, reviewers, retro, PR ready
