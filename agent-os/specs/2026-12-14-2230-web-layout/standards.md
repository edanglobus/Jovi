# Standards for B99

- `web/app.md`: thin routes, features behind `index.ts`, `t()`, tokens only, start/end, tests in node with `renderToString`
- `global/folder-structure.md`: `src/features/<f>/` with `index.ts`; shared web components in a feature (`features/ui`)
- `global/encapsulation.md`: `shell` uses `ui` only through its door
- `global/reuse.md`: one component per Figma name; page state logic in one plain `.ts`
- `global/constants-and-text.md`: words in `src/i18n/en.ts`, sizes as named constants
- `global/naming.md`, glossary: section names as in the design and glossary
- `security/permissions.md`: sections shown by action, display only
- `testing/*`: Given/When/Then names, tests next to code
- ADR 0016 (owner web is its own app), autopilot "UI built for change"
