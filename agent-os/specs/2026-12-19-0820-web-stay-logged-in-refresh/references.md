# References for B277

- PR #459 security review: `sessionKeeper` leaves supabase-js auto refresh on
- `agent-os/specs/2026-12-15-0135-web-stay-logged-in/shape.md` (B118): rule 2, Design 7
- `agent-os/specs/2026-12-15-0555-web-session-hardening/` (B163)
- `agent-os/decisions/0015-session-after-api-check.md`
- supabase-js `auth.stopAutoRefresh()` removes the ticker and the `visibilitychange` callback
  (`@supabase/auth-js` 2.120 `GoTrueClient.stopAutoRefresh`)
