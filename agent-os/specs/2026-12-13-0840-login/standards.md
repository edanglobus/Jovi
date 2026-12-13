# Standards for this spec

- `security/permissions`: check actions, not roles; deny by default; tests for allow and deny
- `global/errors`: stable codes, safe messages (one neutral login error); `global/logging`: no
  passwords, codes, tokens or phones in logs
- `api/http-contract`: login and username routes are in the REST contract (PR #24) first
- `database/rls`, `database/migrations`: username on `identity.users` (no `business_id`, person
  reads only their own row), unique among all users, deleted ones too (no partial index), new migration
- `testing/tdd`: one test per acceptance line, same words, seen failing first
- `global/naming`: simple words, glossary terms (membership, invite)
