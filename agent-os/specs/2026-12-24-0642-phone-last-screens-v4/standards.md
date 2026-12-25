# Standards that apply

- `mobile/features.md`, `mobile/components.md`, `mobile/ui-and-design.md`: `@jovi/ui` parts, no `className` in the app, 44 pt targets, all states
- `global/reuse.md`: shared parts move down a level (`@jovi/ui`, `features/shell`), never sideways
- `global/encapsulation.md`, `global/folder-structure.md`: only `index.ts` is imported from another feature
- `global/constants-and-text.md`, `global/naming.md`: every word through `t()`, simple words that fit any service business
- `security/permissions.md`: check actions, not roles; the app only hides, the API decides
- `security/input-and-data.md`: typed passwords and codes stay in the form only
- `testing/tdd.md`, `testing/test-types.md`: same words as `acceptance.md`
- `git/pull-requests.md`: the phone bundle cap
