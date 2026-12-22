# Tasks: Help and feedback API (B327)

Status: approved
Spec approved by: Edan (V0 release basics on the roadmap, Edan 2026-12-22, and backlog B327, derived by autopilot) on 2026-12-22

Every acceptance line restates the B327 row (text, screen, app version, device; business_id and
RLS; rate limited; emailed to SUPPORT_EMAIL through the email port; SUPPORT_EMAIL in the config
schema) or an existing standard (contract, idempotency, config, logging, permissions). Lines
that would need a new product choice are in "Out of scope" and the needs-edan issue.

- [x] 1. Save spec documentation and the contract (`packages/shared/src/contract/support.ts`)
- [x] 2. Red (`test-writer`): spread `supportRoutes` into `apiRoutes`, `pnpm contract`, stage
      `apps/api/openapi.yaml`; failing tests for every acceptance line (route, use cases with
      fakes, config, pgTAP `supabase/tests/feedback.sql`)
- [x] 3. Config: `SUPPORT_EMAIL` in the schema, `.env.example`, Terraform stack, `configSummary`
- [x] 4. Migration `<ts>_feedback.sql`: schema `support`, table, RLS, `send_feedback`,
      `feedback_email`; version after the newest on `pre-develop` and open PRs
- [x] 5. Module `apps/api/src/modules/support`: send use case, rate limits, route, repo,
      `FeedbackSent` listener, wired in `app.ts`
- [x] 6. Docs: `architecture.md` row (done in the spec commit), permission matrix row
- [x] 6b. Review fix: migration `<ts>_feedback_erase.sql` redefines `identity.erase_member_data`
      to set the person's feedback `text` and `device` to `Removed` (pgTAP in `feedback.sql`)
- [ ] 7. `pnpm verify` green, reviews, retro, PR ready
