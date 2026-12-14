# References for B49

- `scripts/db-test.sh`, `scripts/db/supabase-stub.sql`: the pgTAP harness this copies
- `apps/api/src/platform/db.ts`: `createPostgresDb`, `asCaller`, `mapDbError`
- `apps/api/src/app.ts` (`createApp` deps), `platform/http/token.ts` (`Caller`), `readBusinessesClaim` in `@jovi/shared`
- `supabase/migrations/20261213190000_owner_onboarding.sql` (`jovi_api` role), `20261214184500_record_checks.sql` (token hook)
- `.github/workflows/ci.yml` job `db`
- Specs that left this out: `2026-12-13-1900-owner-onboarding`, `2026-12-13-2255-db-permission-403`, `2026-12-14-1845-record-checks`, `2026-12-14-1800-db-call-limits`, `2026-12-14-1410-business-create-limit`
