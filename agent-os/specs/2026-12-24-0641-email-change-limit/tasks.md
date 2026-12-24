# Tasks: a limit on email changes, and three old functions go

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-24
B585 follows `reference/product-spec.md`, "Dev security": per-user rate limits. B576 is a chore from the
backlog. Edan has not seen the number 5, it is ours ("Autopilot defaults" in `shape.md`)

- [x] 1. Spec, contract text, `pnpm contract`
- [x] 2. Red, API: the email change lines
- [x] 3. Red, pgTAP: `drop_old_overloads.sql`
- [x] 4. Green: the check in `requestEmailChange`, its 429 with `retryAfterSeconds` in the route
- [x] 5. Migration `20261224190000_drop_old_overloads.sql`
- [x] 6. Move the callers to the newer functions: `seed-local.ts`, and every pgTAP file that
      `grep -lE "send_offers|create_invite|resend_invite" supabase/tests/*.sql` lists. Fixtures and calls only, no
      expected answer changes, except:
  - `offers_free_techs_only.sql`: the test of the 3-argument call goes, plan one lower
  - `team_list.sql`, `tech_invites.sql`, `offer_accept.sql`, `business_isolation.sql`: the old signatures leave
    the grant lists (the newer ones are, or get, listed)
- [x] 7. `supabase/AGENTS.md`: the notes that say "drop once no older version runs"
- [ ] 8. `pnpm verify`, `pnpm test:db`, reviews (code, spec, security, db), retro, PR body says what is dropped
