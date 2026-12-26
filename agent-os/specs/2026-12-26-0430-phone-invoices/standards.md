# Standards that apply

- `mobile/features.md`, `mobile/components.md`, `mobile/ui-and-design.md`: one door per feature, parts from `@jovi/ui`, the drawn picture
- `global/reuse.md`, `global/encapsulation.md`: the web's rules moved down to `@jovi/shared`, not copied
- `api/http-contract.md`: one Idempotency-Key per action, kept for Try again
- `database/money-and-time.md`: totals are the API's cents; days in the business's zone
- `security/permissions.md`: the page checks actions, not roles; the API decides
- `global/logging.md`: the PDF link is never logged or kept
- `global/naming.md`, `testing/tdd.md`, `testing/test-types.md`
