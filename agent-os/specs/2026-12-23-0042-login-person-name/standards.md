# Standards for B483

- `api/http-contract.md`: the contract first, `signed_in` for the caller's own record
- `database/rls.md`, `database/migrations.md`: own row as the caller, no `DROP`
- `global/reuse.md`, `encapsulation.md`: shared web reads move down to `features/ui`
- `global/constants-and-text.md`, `naming.md`: words through i18n
- `security/secrets.md`: no names in logs
- `testing/tdd.md`, `test-types.md`: red first, same words
