# Tasks: change a closed job's tech share (B260)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-19

- [x] 1. Spec: shape, acceptance, standards; contract piece `correctionTechPercentSchema` (not
      wired yet)
- [ ] 2. Red: wire `techPercent` into `correctJobAmount` and `previewJobCorrection`,
      `pnpm contract`, failing pgTAP (`job_tech_share_change.sql`), API and web tests
- [ ] 3. Green: migration `20261219120000_job_tech_share_change.sql`, use case and repo, percent
      stepper moved to `features/ui`, Change link, i18n
- [ ] 4. `pnpm verify` green, reviews, retro, PR ready
