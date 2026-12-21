# Tasks: Business logo (B148)

Status: approved
Spec approved by: Edan (issue #171 answer, backlog B148 and designs approved 2026-12-21, derived by autopilot) on 2026-12-21

- [x] 1. Save spec documentation; contract: `businessLogoFile`, `businessLogoSchema`, `getBusinessLogo`, `startBusinessLogo`, `finishBusinessLogo`, `removeBusinessLogo`, page `showBusinessLogo`
- [x] 2. Red: routes into `fileRoutes` and `pageRoutes`, `storageBuckets.logos`, `pnpm contract`; API, pgTAP, messaging and web tests from `acceptance.md`
- [x] 3. Migration: `logos` bucket, `files.business_logos`, Storage RLS, logo functions, `files.current_logo` door, messaging answers gain `logoId`
- [x] 4. `LogoReader` port, fake and `off` in `integrations/storage`; logo token; files use cases and routes; `/logo/{token}`
- [x] 5. Messaging: logo on the receipt page (and its CSP) and in the receipt, on-the-way and review emails
- [x] 6. Web: Logo card and `use-business-logo` in the Business details drawer
- [ ] 7. `pnpm verify` green, reviews, retro, PR ready; needs-edan issue for the reader credential
