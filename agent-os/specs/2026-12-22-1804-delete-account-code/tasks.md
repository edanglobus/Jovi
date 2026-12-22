# Tasks: Emailed code before Delete my account (B391)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-22

Approval note: every line traces to Edan's yes on #623 (point 4), backlog row B391 and the limits
of B132. Small choices are recorded in `shape.md`, Decisions.

- [x] 1. Spec; contract `requestAccountDeletionCode`
- [ ] 2. Red: `deleteMyAccount` body and errors, new route in `identityRoutes`, `pnpm contract`;
      pgTAP, route, application and db tests; existing callers move to `delete_my_account(true)`
- [ ] 3. Green: migrations, shared code check, repo, application, routes, door
- [ ] 4. `pnpm verify` green, reviews, retro, PR ready
