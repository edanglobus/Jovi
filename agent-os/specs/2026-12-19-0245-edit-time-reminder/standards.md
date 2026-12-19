# Standards for B204

- `database/migrations.md`: new migration, never edit a merged one; a new argument is drop and create
- `database/rls.md`: definer functions granted to `jovi_api` only; helpers granted to no one
- `api/http-contract.md`: 409 `tech_busy` with `details` path `busyJobIds`, same as assign
- `testing/test-types.md`: pgTAP in `supabase/tests`; route tests next to the route
- `testing/tdd.md`: one test per acceptance line, same words; see it red first
- `global/encapsulation.md`: jobs calls `dispatch.lock_tech_time` (precedent: jobs calls
  `dispatch.open_offer_tech_ids`); messaging reads job time as the sweep already does
- Learnings 2026-12-14 [db]: lock the job row first, then other locks
- ADR 0014 (API role `jovi_api`)
