# Tasks: Quiet hours and unavailable techs (B75)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-14

- [x] 1. Save spec documentation
- [x] 2. Contract `getQuietHours`, `setQuietHours` (messaging), `getAvailability`,
      `setAvailability` (dispatch), `sendOffers` error texts, `pnpm contract`
- [x] 3. pgTAP from acceptance (red), then migration: `messaging.quiet_hours`,
      `dispatch.availability`, window and urgent functions, senders answer `push`,
      `send_offers` skips or refuses unavailable techs, reads and sets (green)
- [x] 4. Use cases, repos and routes; register the four routes, `pnpm contract`; `pushAll`
      skips `push: false` (tests first)
- [ ] 5. Docs, `pnpm verify`, reviewers (`db-reviewer` too), retro, PR ready
  - [x] Docs (shape.md errors agree with the contract)
  - [x] `pnpm verify` green, review findings fixed
  - [ ] Reviewers, retro, PR ready
