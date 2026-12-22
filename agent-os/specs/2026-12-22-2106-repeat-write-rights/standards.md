# Standards for B407

- `api/http-contract.md`: once-only actions, 404 not 403 for a row the caller may not see. The build
  updates it: use `onceAsCaller` with a fresh read when the answer holds details
- `api/modules.md`, `global/encapsulation.md`, `global/reuse.md`: shared code goes down to
  `platform`, no import between modules' insides
- `database/migrations.md`: works with the version already running, no drop now
- `database/rls.md`: definer functions, `search_path = ''`, grants to `jovi_api` only
- `database/money-and-time.md`: cents; ledger append-only, a repeat writes nothing
- `security/permissions.md`, `security/input-and-data.md`: actions checked live, no personal data
  in logs
- `testing/tdd.md`, `permission-matrix.md`, `test-types.md`; pgTAP in `supabase/tests`
- `global/naming.md`, `global/comments.md`, `global/errors.md`
