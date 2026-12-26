# Standards that apply

- `security/permissions.md`: the API decides; the phone keeps nothing it was refused
- `global/reuse.md`: `orRefused`, `isRefused` and `isGoneCode` of `@jovi/shared`, no second list of codes
- `global/errors.md`, `global/constants-and-text.md`: words through `t()`
- `mobile/features.md`, `mobile/components.md`: one door per feature, thin screens
- `testing/tdd.md`, `testing/test-types.md`: the real screens over a fake API (`test/screen.fake.ts`)
