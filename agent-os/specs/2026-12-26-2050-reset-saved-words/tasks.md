# Tasks: a reset that saved the password says so (B744)

Status: approved
Spec approved by: Edan (V0 acceptance, derived by autopilot) on 2026-12-26
Edan did not approve it by hand. It comes from backlog row B744 and the auth lines of `product-spec.md`; no V0 acceptance line names it.

- [x] 1. Spec, and the new code in the contract and `openapi.yaml`
- [x] 2. Failing tests from `acceptance.md`; change the B132 test that expects `auth_unavailable` after the save
- [x] 3. API: `password_saved` once the password is saved
- [x] 4. Shared: `password_saved` is `log_in_next`
- [x] 5. `pnpm verify`, PR ready
