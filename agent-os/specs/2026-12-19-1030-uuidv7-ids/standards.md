# Standards for this spec

- Shared: `packages/shared/AGENTS.md` (pure, no Node-only APIs, everything tested),
  `standards/global/reuse.md` (one maker, shared moves down a level)
- Database: `standards/database/migrations.md` (new file that sorts after the newest migration on
  pre-develop at merge, never edit a merged one), `rls.md` (`search_path = ''`, explicit grants: platform revokes execute from
  public), `supabase/AGENTS.md`
- Mobile: `standards/mobile/features.md` (hooks wire devices, logic stays pure and tested)
- Tests: `standards/testing/tdd.md`, `test-types.md` (vitest, pgTAP)
- Words: `standards/global/naming.md`, `standards/global/comments.md`
