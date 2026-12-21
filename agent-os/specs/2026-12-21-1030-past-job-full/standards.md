# Standards for B316

- `api/http-contract.md`: contract first; access `job.view_all` (same as `getJobDetail`); 404 not 403 for rows the caller may not see; 409 for a job with no money
- `api/modules.md`, `global/encapsulation.md`: the route lives in `jobs`; names through identity doors; `search` reaches `past-job` only through its door, as `history` does
- `database/migrations.md`, `database/rls.md`: new migration file, definer function with `search_path = ''`, executed by `jovi_api` only, `platform.can` checked live; no table change
- `database/money-and-time.md`: integer cents, cuts from the API, no money math on the phone; times UTC on the wire, shown in the business time zone
- `security/permissions.md`, `testing/permission-matrix.md`: owner vs tech, business A vs B, live permission, no sign-in
- `mobile/features.md`, `mobile/components.md`, `mobile/ui-and-design.md`: screens thin, logic in `.ts`; `@jovi/ui` cards and tokens; each card has its own loading and error
- `global/constants-and-text.md`, `global/naming.md`: text through `t()`; glossary words (past job, share, parts, timeline)
- `testing/tdd.md`, `testing/test-types.md`: one test per acceptance line, same words
