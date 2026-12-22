# Standards for this spec

- `standards/database/migrations.md`: works with the version already running, no drop in this release
- `standards/database/rls.md`: definer function with `search_path = ''`, least grants
- `standards/security/input-and-data.md`, `standards/global/logging.md`: only HMACs saved, logs
  hold the limit name only
- `standards/global/config.md`: abuse limits are constants, not config
- `standards/api/http-contract.md`: error texts in the contract, then `pnpm contract`
- `standards/testing/tdd.md`, `standards/testing/test-types.md`
