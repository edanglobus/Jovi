# Standards for this spec

- Database: `standards/database/migrations.md` (new version after every open PR, replace the
  function in a new file, never edit the merged one), `rls.md` (no client grant on
  `identity.login_attempts`)
- Security: `standards/security/input-and-data.md` (only HMACs stored), `secrets.md`
- API: `standards/api/modules.md`, `standards/global/errors.md` (one clear error per cause),
  `logging.md`
- Tests: `standards/testing/tdd.md`, `test-types.md`, `permission-matrix.md`;
  `supabase/AGENTS.md` (pgTAP, act as `jovi_api`)
