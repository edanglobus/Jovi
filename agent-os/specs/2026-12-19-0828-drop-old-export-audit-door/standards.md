# Standards for B269

- `database/*`: additive migration, never edit a merged one; `jovi_api` definer list in `business_isolation.sql`
- `database/audit-and-delete.md`: audit log append-only; actions that change no row go through a narrow door
- `security/permissions.md`: narrow doors only, no definer that checks membership but not the right
- `testing/tdd.md`: Given/When/Then names; never weaken a test (removed lines test a function that no longer exists; each "no audit row" check is replaced, not dropped)
- `global/encapsulation.md`: platform code only through its one door
