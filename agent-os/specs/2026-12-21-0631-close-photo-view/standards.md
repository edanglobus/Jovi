# Standards for B314

- `api/http-contract.md`: contract first; `signed_in` plus `assertMember`, the third exception (job files, `jobs.file_access` live); 404 not 403
- `api/modules.md`, `global/encapsulation.md`: the route lives in `files`; other modules only through doors; `past-job` reaches `history` and `auth` only through their doors
- `database/migrations.md`, `database/rls.md`: new migration file, definer function with `search_path = ''`, executed by `jovi_api` only; no table change
- `security/input-and-data.md`, `global/logging.md`, `global/errors.md`: signed urls never in logs, errors or a saved cache; Storage refused answers 404 and logs step and status only
- `security/permissions.md`, `testing/permission-matrix.md`: owner vs tech, business A vs B, live permission, no sign-in
- `database/money-and-time.md`: times are UTC on the wire, shown in the business time zone
- `mobile/features.md`, `mobile/components.md`, `mobile/ui-and-design.md`: new `past-job` feature with one door; screens thin, logic in `.ts`; `@jovi/ui` and tokens
- `web/app.md`: drawer card and overlay as thin components over pure `.ts`; text through `t()`
- `global/constants-and-text.md`, `global/naming.md`: `ATTACHMENT_LINK_SECONDS`, glossary words (close photo, past job)
- `testing/tdd.md`, `testing/test-types.md`: one test per acceptance line, same words
