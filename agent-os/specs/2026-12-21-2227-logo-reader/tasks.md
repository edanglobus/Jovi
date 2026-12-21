# Tasks: Logo reader and logo file clean-up (B318)

Status: approved
Spec approved by: Edan (#574 + V0 acceptance, derived by autopilot) on 2026-12-21

- [x] 1. Save spec documentation (no contract change)
- [ ] 2. Red: adapter and `createLogoReader` tests in `storage.test.ts`; handler tests; pgTAP `logo_cleanup.sql`; logo link tests with the reader on
- [ ] 3. `createSupabaseLogoReader`, `createLogoReader(config)`, wired in `server.ts`
- [ ] 4. Migration: `file_removed_at`, `files.stale_files` with `logo_id`, `files.mark_logos_removed`
- [ ] 5. Files: `StaleFile.logoId`, `markLogosRemoved`, handler keeps only own `logos` paths
- [ ] 6. `infra/README.md`: without `supabase-secret-key` logos show initials (fourth use); stale comments in `port.ts`, `app.ts`
- [ ] 7. `pnpm verify` green, reviews, retro, PR ready
