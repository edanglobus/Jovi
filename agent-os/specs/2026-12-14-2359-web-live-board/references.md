# References for B122

- Product spec F7 (`agent-os/product/reference/product-spec.md`), v0-acceptance F3 (5 seconds)
- B100 spec: `agent-os/specs/2026-12-14-2300-web-dashboard` (polls every 4 s, `refreshEvery`)
- Hook today: `apps/web/src/features/dashboard/hooks/use-dashboard.ts`
- Supabase client: `apps/web/src/features/auth/supabase-auth-client.ts`, `web-auth.ts`
- RLS: `jobs_read` (`20261214184500_record_checks.sql`), `jobs_read_given` (`20261214002000_offer_accept.sql`)
