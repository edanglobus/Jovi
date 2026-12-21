# Standards for B313

- `testing/tdd.md`, `testing/test-types.md`: one test per acceptance line, same words; route tests
  with fakes, `*.db.test.ts` and pgTAP where the DB decides
- `testing/permission-matrix.md`: tech vs owner, business A vs B for the same login
- `database/rls.md`, `security/permissions.md`: actions per business, not roles
- `api/integrations` rule (AGENTS.md): vendors behind ports with fakes; the test uses the SMS and
  email fakes from `integrations/*/fake.ts`
- `global/naming.md` and glossary: invite, membership, owner, technician
