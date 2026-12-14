# Shape: Constants, text and format helpers (B54)

- **Where**: the engine is in `@jovi/shared` so it is tested once and the API can reuse it
  (`createTranslator`, `formatMoney`, `formatDate`, `errorText`, `appLocales`, `textDirection`).
  The app owns its words: `apps/mobile/src/i18n/en.ts` and `index.ts` (`t`, `errorText` bound to
  English). Keys are typed from `en.ts`, so a wrong key fails typecheck
- **Plurals**: a text is a string or `{ one, other }` (plus other `Intl.PluralRules` forms);
  `Intl.PluralRules(locale)` picks the form, `{count}` is filled in
- **Fallback**: a locale's dictionary may miss keys (`Partial`); English fills them
- **Limits** move from `contract/` to `constants/limits.ts`; `@jovi/shared` exports stay the same
- **RTL lint**: a Biome GritQL plugin (`biome-plugins/rtl-start-end.grit`), on in an override for
  `apps/mobile/**` and `packages/ui/**` only. Tested by `scripts/rtl-lint.test.mjs`, which lints
  code through Biome's stdin
- **App tests**: `apps/mobile` gets vitest for pure TS (no React Native imports in tests)
- No API routes, no migrations
