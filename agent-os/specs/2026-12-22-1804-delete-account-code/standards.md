# Standards for this spec

- `standards/api/http-contract.md`: contract first, one stable code per error
- `standards/security/input-and-data.md`, `standards/global/logging.md`: only HMACs saved, no email
  or code in logs
- `standards/security/permissions.md`, `standards/database/rls.md`: caller's own record, definer
  functions with `search_path = ''`, least grants
- `standards/database/migrations.md`: check added `not valid`, validated in a second file
- `standards/testing/tdd.md`, `standards/testing/test-types.md`
