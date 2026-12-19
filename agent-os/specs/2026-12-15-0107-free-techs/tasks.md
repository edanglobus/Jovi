# Tasks: Who is free for a job's time (B145)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-15

- [x] 1. Save spec documentation
- [x] 2. Contract: `getFreeTechs`, `freeTechSchema` in `contract/jobs.ts` next to the calendar (shape.md). Not in `jobRoutes` yet: the drift test refuses a contract route the app does not serve, so `test-writer` adds it, runs `pnpm contract` and stages `openapi.yaml` with the red tests
- [x] 3. Tests (red): pgTAP for `jobs.free_techs`; repo and route tests
- [x] 4. Migration (`jobs.free_techs`, grant to jovi_api), repo, use case, route (green)
- [ ] 5. Finish
  - [x] Docs, `pnpm verify` and full pgTAP green
  - [x] Reviewers ran: code, spec, security, db
  - [ ] Retro, PR ready
