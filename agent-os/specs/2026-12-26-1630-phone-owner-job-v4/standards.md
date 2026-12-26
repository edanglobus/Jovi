# Standards that apply

- `mobile/ui-and-design.md`, `mobile/components.md`, `mobile/features.md`: `@jovi/ui` parts and tokens, no `className` in the app, 44 pt targets, all states
- `global/reuse.md`, `global/encapsulation.md`: use what `@jovi/ui` and `features/shell` have; only `index.ts` is imported from another feature
- `global/constants-and-text.md`, `global/naming.md`: words stay behind `t()`, simple names
- `security/permissions.md`, `security/input-and-data.md`: buttons follow actions, customer details only as the API gives them
- `testing/tdd.md`, `testing/test-types.md`: same words as `acceptance.md`, no test weakened
- `git/pull-requests.md`: size of the PR and the phone bundle limit
