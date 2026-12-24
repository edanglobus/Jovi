# Standards that apply

- `security/input-and-data.md` (rate limits), `global/config.md` (abuse guards are constants)
- `api/http-contract.md`: contract first, then `pnpm contract`
- `database/migrations.md`: drop only after no running code uses it; say it in the PR
- `global/reuse.md`: `platform/rate-limit.ts`, no second counter
- `testing/tdd.md`; `supabase/AGENTS.md`: grants, `business_isolation.sql`
