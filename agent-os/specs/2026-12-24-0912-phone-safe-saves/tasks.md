# Tasks: safe saves on the phone, and Jobs keeps its rows

Status: approved
Spec approved by: Edan (V0 F15 and backlog row B557, derived by autopilot; how it is saved is an autopilot decision) on 2026-12-24

- [x] 1. Save spec documentation (no contract change, no table)
- [x] 2. Red, saving: `chunked-storage.test.ts`. A memory store that stops after step n, in a loop over every n.
      One older test, "a smaller value saved over a bigger one", names the keys `k.0` and `k.count`: a second save is now in
      `k.b.0`. Change that name only; it still checks that no old chunk is left. The other four stay as they are.
      The closes line: a new file in `features/auth`, not in `tech-job` (#899 has it), with `createActionQueue`
      by its file path only if the boundary rules allow it; else save the same JSON list through the storage
- [x] 3. Green: `chunked-storage.ts`, its two file comments too
- [x] 4. Red, Jobs: `jobs-kept-rows.test.ts`, the whole screen on the real `InfiniteQueryObserver`, with
      `apps/mobile/test/screen.fake.ts` as it is (#901 changes that file: don't edit it)
- [x] 5. Green: `jobs-read.ts`, `use-jobs-list.ts`, then the line in `JobsList.tsx`
- [x] 6. Docs: the secure-store line and the Jobs line in `apps/mobile/AGENTS.md` (#899 and #901 change it too: only those lines)
- [ ] 7. `pnpm verify` green, reviews (security too: the login session is saved here), retro, PR ready
