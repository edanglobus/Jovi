# Standards for B582

- `global/reuse.md`: checks and save move down to `@jovi/shared`; neither app keeps a copy
- `global/encapsulation.md`: both apps import from the `@jovi/shared` door only
- `global/constants-and-text.md`: words in each app's `i18n/en.ts`; shared answers codes
- `mobile/features.md`, `mobile/components.md`, `mobile/ui-and-design.md`: logic in plain `.ts`, reads and
  writes in a hook, thin sheet; `@jovi/ui` parts (`Input`, `ShareChoices`, `Dialog`) and tokens
- `global/errors.md`: read error codes, never messages; `mayHaveWorked` says if a call may have worked
- `security/permissions.md`: `business.manage` and `team.manage` on the phone are display only
- `testing/tdd.md`: Given/When/Then names, one test per acceptance line
