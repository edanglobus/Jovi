# Standards that apply

- `mobile/features.md`, `mobile/components.md`, `mobile/ui-and-design.md`; `apps/mobile/AGENTS.md` "Shell" (sheets),
  `packages/ui/AGENTS.md` "Phone building blocks"
- `global/reuse.md`: the invite rules move down to `@jovi/shared`; one form for new and waiting
- `global/encapsulation.md`: one door per feature; phone parts only from `@jovi/ui`
- `global/constants-and-text.md`: every word through `t()`; `PRODUCT_NAME`, `INVITE_DAYS`, never typed again
- `global/logging.md`: the link, phone and email are never logged or kept
- `security/permissions.md`: `team.manage` in the business of the address; the API checks every call
- `testing/tdd.md`, `testing/test-types.md`, `testing/permission-matrix.md`: only the old lines listed in `shape.md` change
