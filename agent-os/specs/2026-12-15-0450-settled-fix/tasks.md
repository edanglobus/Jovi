# Tasks: Fix after settlement (B70)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-15

- [x] 1. Save spec documentation
- [x] 2. pgTAP from acceptance (red): new `supabase/tests/settled_fix.sql`; the B18 settled line
      in `supabase/tests/settlement.sql` now expects the correction
- [x] 3. Migration `20261215045000_settled_fix.sql`: `jobs.correct_check` without the settled
      check, lock kept (green)
- [ ] 4. Glossary "Settlement", `scripts/db-test.sh` and `pnpm verify` green, reviewers, retro,
      PR ready
