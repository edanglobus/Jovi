# Standards that apply

- `global/reuse.md`: one copy of a rule; shared code moves down a level, never sideways
- `global/encapsulation.md`: `@jovi/shared` and `features/ui` only through their `index.ts`
- `global/constants-and-text.md`: words stay in each app, through `t()`
- `security/input-and-data.md`: the app checks what the API checks; the API decides
- `web/app.md`: the first load stays in budget; words are named whole or by their start (`` `settings.zone.${key}` ``)
- `testing/tdd.md`: pins first, then red; no old test is weakened
