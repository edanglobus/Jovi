# Tasks: Close job (B16)

Status: in progress
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-14

- [x] 1. Save spec documentation
- [ ] 2. Domain: `splitPartLines` in ledger, `paymentMethods` and `defaultPaidTo` in `@jovi/shared`
      (tests first)
- [ ] 3. Contract `closeJob` in `packages/shared/src/contract/jobs.ts`, idempotent routes allowed
      with 409 `idempotency_key_reused`, `pnpm contract`
- [ ] 4. pgTAP from acceptance (red), then migration: `platform.idempotency_keys` and its
      functions, `ledger.entries`, `ledger.record_job_close`, close columns and `jobs.job_parts`,
      `jobs.close_view`, `jobs.close_job` (green); isolation fixtures
- [ ] 5. Platform `onceOnly` helper, use case, repo and HTTP route (tests first)
- [ ] 6. Docs, `pnpm verify`, reviewers, retro, PR ready
