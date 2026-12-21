# Standards for B38

- `api/http-contract.md`: contract first; public `/auth` route with `noBusinessCheck`; errors listed
- `api/http-contract.md` errors: one 404 `invite_not_found` for every dead token (no leak of why)
- `security/input-and-data.md`, `security/permissions.md`, B52 shape: IP limit with `platform/rate-limit.ts` and `clientIp`; token in the
  body, never logged
- `database/migrations.md`, `database/rls.md`, `database/audit-and-delete.md`: new migration only,
  definer functions `execute` to `jovi_api` only, audit row with no personal values
- `mobile/features.md`, `mobile/components.md`, `mobile/ui-and-design.md`: thin screens, logic in
  `.ts`, `@jovi/ui` only, words through `t()`, built from the approved designs
- `global/reuse.md`: `inviteLink`, `toE164`, `INVITE_NAME_MAX` from `@jovi/shared`; `ShareChoices`
  from `@jovi/ui` (#560); never copied
- `global/naming.md` and glossary: invite, membership, technician; "Tech share" in the UI
- `testing/tdd.md`, `testing/test-types.md`: one test per acceptance line, same words
