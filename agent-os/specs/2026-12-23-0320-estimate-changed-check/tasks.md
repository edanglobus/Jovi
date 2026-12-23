# Tasks: editing and sending an estimate check what the person saw (B486)

Status: approved
Spec approved by: Edan (V0 acceptance, B332 and B417, derived by autopilot) on 2026-12-23

- [x] 1. Save spec documentation; contract: `updatedAt` and `estimate_changed` on `editEstimate`
      and `sendEstimate`, `pnpm contract`. The API takes the field but ignores it until task 4
- [x] 2. Red (`test-writer`): `estimates.routes.db.test.ts` (`inOrderAtJobRow` for the orders),
      pgTAP in `supabase/tests/estimates.sql` and the new signatures in `business_isolation.sql`,
      web page tests with the check in `test/estimate-page.fake.tsx`. Some 400, 404 and "as
      before" lines may pass at once
- [x] 3. Green: migration `20261223220000_estimate_changed_check.sql`, from the newest bodies
      (`shape.md`, Database)
- [x] 4. Green: jobs module: ports, use cases, repo, routes, the refusal's message
- [x] 5. Green: web: `api.ts` and `use-estimate-editor.ts`
- [x] 6. Docs: `supabase/AGENTS.md` (a new bullet), `apps/web/AGENTS.md` (what a save and a send hold)
- [ ] 7. `pnpm verify` and `pnpm test:db` green, retro done, PR ready
