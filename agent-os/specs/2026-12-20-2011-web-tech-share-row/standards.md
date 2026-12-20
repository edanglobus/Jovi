# Standards for this spec

- `web/app`: thin drawer, pure logic in `share.ts`, state in a hook, words through `t()`, typed
  client, `codeOf` from `@jovi/shared`
- `global/encapsulation`, `global/reuse`: `features/ui` door for `PercentStepper`, `stepPercent`
  and the moved share choice; nothing from `features/team` in jobs (shared code moves down)
- `global/constants-and-text`, `global/naming`: glossary "Tech share", "Business default"
- `database/money-and-time`: cents only, whole percents 0-100
- `security/permissions`: `team.manage` for display only; the API decides
- `testing/tdd`, `testing/test-types`, `testing/permission-matrix`
