# Tasks: Web stay logged in, one refresh owner (B277)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-19

- [x] 1. Save spec documentation
- [ ] 2. Write failing tests (red) in `apps/web/src/features/auth/supabase-auth-client.test.ts`, one per acceptance line (spy on the real client's `auth.stopAutoRefresh` / `startAutoRefresh`, count `grant_type=refresh_token` calls in the `stubBrowser` fetch)
- [ ] 3. `supabase-auth-client.ts`: stop auto refresh when the box is ticked (before `verifyOtp` / `setSession`), start it again in the `moveToTab()` paths; header comment says who owns the refresh token
- [ ] 4. Docs: B118 `shape.md` Design 7 points to this spec for the stop and start
- [ ] 5. `pnpm verify` green, reviewers (code, spec-verifier, security: auth), retro, PR ready
