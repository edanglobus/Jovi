# Standards for B283

- `global/constants-and-text.md`: every word through `t()`, one key per app in `en.ts`
- `global/reuse.md`: one `personName` per app instead of per-feature `techName` copies
- `global/naming.md`, glossary: the word is "Removed person"
- `global/encapsulation.md`: features import the helper from `src/i18n`, never another feature's internals
- `mobile/features.md`: screen logic in plain `.ts`, tested in node
- `web/app.md`: logic in plain `.ts`, pages without hooks stay thin
- `testing/tdd.md`, `testing/test-types.md`: one Given/When/Then test per acceptance line
