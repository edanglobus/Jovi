# Standards for B122

- `web/app.md`: TanStack Query for server data, only `supabase-auth-client.ts` imports supabase-js, page logic in plain `.ts`, `*.dom.test.tsx` for hooks
- `global/encapsulation.md`: `dashboard` uses `auth` only through `index.ts`
- `integrations` idea on the web: realtime behind the small `LiveJobs` port with a fake
- `global/constants-and-text.md`: `DASHBOARD_REFRESH_MS`, `DASHBOARD_LIVE_CHECK_MS`, throttle as named constants
- `database/migrations.md`, `database/rls.md`: new migration only, no DDL, RLS unchanged, pgTAP check
- `security/permissions.md`: RLS decides what Realtime sends; the payload is never shown
- `testing/*`: Given/When/Then names, tests next to code
