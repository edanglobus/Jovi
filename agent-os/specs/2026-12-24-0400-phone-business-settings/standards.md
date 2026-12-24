# Standards that apply

- `mobile/features.md`: thin routes and screens, one door, loading, empty, error and offline states
- `mobile/ui-and-design.md`, `mobile/components.md`: `@jovi/ui` parts, tokens, no `className` in the app, 44 pt targets
- `global/reuse.md`: rules both apps share go to `@jovi/shared`; Team's read comes through the team door
- `global/encapsulation.md`, `global/folder-structure.md`: only `index.ts` is imported from another feature
- `global/constants-and-text.md`: every word through `t()`, the same sentences as the web
- `database/money-and-time.md`: whole cents, the example only from `exampleSplit`; dates in the business time zone
- `security/permissions.md`: check actions, not roles; the app only hides, the API decides
- `security/input-and-data.md`: names, phones and the address leave memory when access is refused; none in a route or log
- `testing/tdd.md`, `testing/test-types.md`: plain TypeScript tests, same words as `acceptance.md`
- `git/pull-requests.md`: the phone bundle cap
