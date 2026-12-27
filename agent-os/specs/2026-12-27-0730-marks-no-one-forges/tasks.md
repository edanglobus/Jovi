# Tasks: marks no one can forge (B843)

Status: approved
Spec approved by: derived by autopilot (hardening of approved rules, backlog row B843, no product change) on 2026-12-27

- [x] 1. Spec
- [ ] 2. Red: `open_marks.sql`, the two changed lines in `hand_back.sql` and `passed_jobs.sql`, the exception in
      `business_isolation.sql`. The ten fixtures of `shape.md` swap with the build: the functions don't exist before
- [ ] 3. Green: `20261230170000_marks_no_one_forges.sql`, in this order: drop the two guards, table, helpers, revokes, readers, doors
- [ ] 4. Each replaced body compared with its newest definition: only the setting lines, their comments and the definer of
      `lock_closed_money` differ
- [ ] 5. The ten fixtures
- [ ] 6. Docs: `database/rls.md` (the new exception), `supabase/AGENTS.md` (early close, erase of a copy, "Never open a guard by a setting")
- [ ] 7. PR body: note on the two dropped triggers; follow-up row for `documents.erasing`
- [ ] 8. `scripts/db-test.sh` and `pnpm verify` green, retro, reviewers (db, security)
