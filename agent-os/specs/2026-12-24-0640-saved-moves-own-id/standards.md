# Standards for B577 and B578

- `api/http-contract.md`: an optional field for older apps, the same error code as the close
- `api/modules.md`: files never reads the jobs table, it asks a `jobs` function
- `database/migrations.md`, `database/rls.md`, `supabase/AGENTS.md`: `create or replace` keeps grants, a new definer function is revoked
- `mobile/features.md`, `apps/mobile/AGENTS.md`: plain functions for the rules, the phone behind a port with a fake
- `global/logging.md`, `global/errors.md`: no customer data in a log, errors in words by code
- `global/reuse.md`: `seenTechId` and `jobTechChanged` of the contract, `Refused`, `keptUri`, `removeFile`
- `testing/tdd.md`, `testing/test-types.md`, `testing/permission-matrix.md`
