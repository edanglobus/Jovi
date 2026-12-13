# Standards for this spec

- `api/http-contract` (rewritten here: REST conventions, contract first)
- `global/errors`: one error body, stable codes, 5xx hidden
- `security/permissions`, `security/input-and-data`: deny by default, zod at the edge
- `global/folder-structure`, `global/encapsulation`: contract in `@jovi/shared`, helper in `platform/http`
- `testing/tdd`: one test per acceptance line, same words
