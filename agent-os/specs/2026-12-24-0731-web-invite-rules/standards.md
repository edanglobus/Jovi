# Standards that apply

- `global/reuse.md`: one copy of a rule; shared code moves down a level, never sideways
- `global/encapsulation.md`: `@jovi/shared` and `features/ui` only through their `index.ts`
- `global/constants-and-text.md`: words stay in each app, through `t()`
- `web/app.md`: the app shows, the API decides; the first load stays in budget
- `testing/tdd.md`: pins first, then red; no old test is weakened
