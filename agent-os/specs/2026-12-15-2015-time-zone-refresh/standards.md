# Standards for this spec

- `standards/mobile/features.md` (server data through TanStack Query hooks, no screen change)
- `standards/database/money-and-time.md` (UTC stored, shown in the business time zone)
- `standards/security/permissions.md` (member route, ADR 0010: one zone per business id)
- `standards/global/reuse.md` (shared hook moves down to `features/shell`), `naming.md`
- `standards/testing/tdd.md`, `test-types.md` (pure TS in vitest)
- Pattern: `shell/hooks/use-app-active.ts` with `board/hooks/use-board.ts` (reread on coming to the front)
