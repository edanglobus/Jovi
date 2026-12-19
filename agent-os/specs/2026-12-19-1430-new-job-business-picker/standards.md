# Standards for B80

- `api/http-contract.md`: contract first, `GET /v1/me/businesses`, `signed_in` + `noBusinessCheck` for the caller's own rows, errors listed
- `security/permissions.md`: the pick is display only; `createJob` checks `job.create` in the body's business
- `database/rls.md`: read under the caller's token; only live memberships (`platform.my_business_ids()` rule)
- `mobile/features.md`, `components.md`, `ui-and-design.md`: thin screen, logic in plain `.ts`, `@jovi/ui` sheet and row, words via `t()`
- `global/encapsulation.md`, `global/reuse.md`: `deviceStorage` from the auth door, existing draft keying reused
- `testing/*`: Given/When/Then names, one test per acceptance line
