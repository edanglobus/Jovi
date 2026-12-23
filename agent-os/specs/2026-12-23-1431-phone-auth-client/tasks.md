# Tasks: the phone loads only Supabase's auth client (B530)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-23
(Technical row, no product decision: the lines trace to backlog row B530 and to today's log in.)

- [x] 1. Prove it: measure, compare the two clients, save spec documentation
- [ ] 2. `package.json` and lockfile: auth-js in, supabase-js to dev (the tests need both)
- [ ] 3. Write the failing tests: sessions and requests, imports and version, zod's import name (red;
      lines that compare with today's client pass from the start: break the saved name once to see them fail)
- [ ] 4. `supabase-auth-client.ts` on auth-js (green)
- [ ] 5. One line in `apps/mobile/AGENTS.md`
- [ ] 6. Export again, compare with `shape.md`
- [ ] 7. `pnpm verify` green, retro done, PR ready
