# References: Log in without SMS (B130)

- ADR 0020 (email first, no SMS in V0; points 6 and 7 are this spec)
- ADR 0013 (API-owned password), ADR 0015 (session minting, API owns codes), ADR 0010
  (one person, many businesses), ADR 0011 (audit rows without values)
- Login spec `2026-12-13-0840-login` (password, username, lockout rules that still hold)
- `2026-12-14-2030-sms-code-limits` (B42 code store, limits, claim then mint, client IP)
- `2026-12-13-2005-tech-invites` (B08), `2026-12-14-0040-neutral-invite` (B45),
  `2026-12-14-1900-join-rate-limit` (B52), `2026-12-13-0640-unique-user-phone` (B33),
  `2026-12-13-1700-verified-user-phone` (B36), `2026-12-13-1900-owner-onboarding` (B07)
- `2026-12-14-2205-web-login` (B97), `2026-12-14-2200-email-port` (B123)
- `reference/product-spec.md` F18, 6 (tech join flow), 8.6; `reference/v0-acceptance.md` F18
- Code read: `apps/api/src/modules/identity` (`sms-codes.ts`, `invites.ts`, `ports.ts`),
  `apps/api/src/integrations/{auth-session,email}`, `supabase/migrations/*_tech_invites.sql`
- Designs: B131 (Figma first, then `design/mobile/onboarding-and-login/`)
