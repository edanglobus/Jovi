# Tasks: owner types why an amount changed (B259)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-19

- [x] 1. Spec: shape, acceptance, standards; contract pieces `MAX_CORRECTION_REASON`,
      `correctionReasonSchema` (not wired yet)
- [ ] 2. Red: wire `reason` into `correctJobAmount` and `ledgerEntrySchema`, `pnpm contract`,
      failing pgTAP (`correction_reason.sql`), API and web tests
- [ ] 3. Green: migration `20261219090000_correction_reason.sql`, use case and repos, web
      Reason box and save key, i18n
- [ ] 4. `pnpm verify` green, reviews, retro, PR ready
