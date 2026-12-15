# Standards for this spec

- `standards/api/http-contract.md` (contract first; `pnpm contract`; 404 for rows not yours)
- `standards/api/modules.md` (messaging reads jobs and identity only through door functions)
- `standards/database/rls.md`, `migrations.md` (new migration, `create or replace`, never edit a merged one)
- `standards/security/permissions.md` (actions, not roles; the app shows, the API decides)
- `standards/mobile/features.md`, `components.md`, `ui-and-design.md`
- `standards/global/constants-and-text.md`, `encapsulation.md`, `naming.md`
- `standards/testing/tdd.md`
- `supabase/AGENTS.md`, `apps/mobile/AGENTS.md`
- ADR 0010 (many businesses): one inbox across businesses, each row names its business
