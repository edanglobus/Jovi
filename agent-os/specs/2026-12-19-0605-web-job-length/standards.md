# Standards for B272

- `web/app.md`: logic in plain `.ts` (`form.ts`), thin components, `t()`, tokens, `*.dom.test.tsx`
- `global/reuse.md`: second use is a copy; never import another app (`pnpm boundaries`)
- `global/constants-and-text.md`: chip lengths a named constant, words in `src/i18n/en.ts`
- `api/http-contract.md`: 400 `validation_failed` path `durationMinutes` shown under the field
- `global/naming.md` and glossary: `durationMinutes` in code, "Length" in the UI
- `testing/tdd.md`, `testing/test-types.md`: one test per acceptance line, same words
