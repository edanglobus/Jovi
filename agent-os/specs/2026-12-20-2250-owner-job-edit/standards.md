# Standards for B273

- `mobile/features.md`, `mobile/components.md`, `mobile/ui-and-design.md`: screen thin, logic in
  plain `.ts`, `@jovi/ui` only, words through `t()`
- `web/app.md`: logic in plain `.ts`, thin components, `t()`, tokens, `*.dom.test.tsx`
- `global/reuse.md`: Length chips, when helpers and Tech busy words are reused through a feature
  door or moved down, never copied
- `api/http-contract.md`: 400 `validation_failed` messages shown under the field of their path;
  409 `tech_busy` details `busyJobIds`
- `database/migrations.md`: `jobs.job_detail` copied from its latest version, `create or replace`
- `global/naming.md` and glossary: `durationMinutes` in code, "Length" in the UI
- `testing/tdd.md`, `testing/test-types.md`: one test per acceptance line, same words
