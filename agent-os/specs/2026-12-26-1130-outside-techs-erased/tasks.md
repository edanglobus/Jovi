# Tasks: outside techs of a closed business are erased (B714)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-26. The 30 days are a default, listed for Edan.

- [x] 1. Spec
- [ ] 2. Failing tests (red): `closed_outside_techs.sql`, lines in `people_without_a_login.sql` and `outside_techs_re_erase.sql`
- [ ] 3. The key: `20261227080000_membership_needs_login.sql`, then `20261227080100_membership_login_checked.sql`
- [ ] 4. The timer: `20261227080200_closed_outside_techs.sql`. Look again for a newer version in open PRs first
- [ ] 5. Docs: `supabase/AGENTS.md` (pg_cron list, Outside techs), `standards/database/audit-and-delete.md` (the 30 days of a closed business)
- [ ] 6. `pnpm test:db`, `pnpm test:restore`, `pnpm verify` green, reviews (db, security), retro, PR ready
