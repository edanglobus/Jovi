# Tasks: Load test with k6 and a seed (B180)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-15
(Every line traces to scale-1000.md, which Edan approved in PR 238. Call mix weights, business
sizes and the key server are autopilot technical choices, see shape.md.)

- [x] 1. Save spec documentation
- [x] 2. Tests (red): `scripts/load/*.test.mjs` for seed plan, seed SQL, target guard, tokens,
      call mix (against `apps/api/openapi.yaml`) and report; widen `test:scripts` to
      `scripts/load/*.test.mjs`
- [x] 3. `seed-plan.mjs`, `seed-sql.mjs`, `target-guard.mjs` (green)
- [x] 4. `tokens.mjs`, `jwks-server.mjs` (green)
- [x] 5. `call-mix.mjs`, `load.k6.js` with `smoke` and `full` scenarios (green)
- [x] 6. `report.mjs` (green)
- [x] 7. `.github/workflows/load-test.yml`: runner Postgres, stub, migrations, login role, key
      server, API, seed, tokens, k6, report; `base_url` fail fast; smoke on PR paths
- [x] 8. Docs: `scripts/load/README.md`, `folder-structure.md` names `scripts/load/`,
      `scale-1000.md` says how to run B180 and what the runner number means
- [ ] 9. `pnpm verify` green, smoke run green on the PR, reviewers (`security-reviewer`), retro, PR ready
