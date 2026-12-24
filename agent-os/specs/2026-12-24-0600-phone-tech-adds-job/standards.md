# Standards that apply

- `mobile/features.md`, `mobile/components.md`, `mobile/ui-and-design.md`; `apps/mobile/AGENTS.md` "Shell", "Today" and "Rules" (New job
  B379, drafts B489, app size, plain `.ts` files and doors)
- `packages/ui/AGENTS.md` "Phone building blocks": nothing new there
- `global/reuse.md`, `global/encapsulation.md`: one form, no copy; other features only through their door
- `global/constants-and-text.md`: every word through `t()`, `UNDO_ADD_SECONDS` from `@jovi/shared`
- `global/errors.md`: words per error code, nothing swallowed. `global/logging.md`: no personal data
- `database/money-and-time.md`: price in cents, time in UTC, the business's zone
- `security/permissions.md`: check the action, not the role; the API decides
- `testing/tdd.md`, `testing/test-types.md`
