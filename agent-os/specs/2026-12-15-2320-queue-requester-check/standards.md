# Standards for B225

- `security/permissions.md`: live check before any side effect, actions not roles; the queue line adds "the requester is checked again at claim"
- `database/rls.md`: definer functions with `search_path = ''`, granted to `jovi_api` only; the invoker helper `person_can` is granted to no role
- `database/migrations.md`: new migrations only, versions 20261215232000, 232010 (indexes), 232020 (validate) sort last; a key or check on an existing table added `not valid`, validated in its own migration; every foreign key has an index (`schema_rules.sql`)
- `api/events.md`: queue items still written in the caller's transaction
- `testing/test-types.md`, `testing/tdd.md`: pgTAP and DB API tests, one per acceptance line, same words; B172/B200/B224 tests keep their assertions
