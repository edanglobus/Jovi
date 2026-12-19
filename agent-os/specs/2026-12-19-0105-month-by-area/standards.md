# Standards for B242

- `api/http-contract.md`: contract first (`getMonthByArea` in the spec commit), answer parsed by the contract schema
- `api/modules.md`, `global/encapsulation.md`: the analytics module reads jobs only through the jobs door function
- `database/money-and-time.md`: integer cents, months in the business time zone
- `database/migrations.md`, `database/rls.md`: definer functions with `search_path = ''`, the jobs door granted to no one, the analytics door to `jovi_api` only; new migration, never edit a merged one; ADR 0010 (one business per sum)
- `security/permissions.md`: 8.6 "own only" by `analytics.view_all`, live in the database
- `security/input-and-data.md`, `global/logging.md`: area text only (city or ZIP), never street, point or customer; nothing personal in logs
- `global/reuse.md`: reuse `camelKeys`, `monthSchema`, `monthScopes`
- `testing/tdd.md`: Given/When/Then names, one test per acceptance line
