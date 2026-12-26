# Standards for B761 to B764

- `global/encapsulation.md`, `global/reuse.md`: words and rows in plain `.ts`, `@jovi/ui` parts, doors only
- `global/constants-and-text.md`: words in each app's `i18n/en.ts`, `MAX_COMING_UP` in `@jovi/shared`
- `mobile/features.md`, `mobile/ui-and-design.md`: thin components, no card when there is nothing to show
- `security/permissions.md`: the board needs `job.view_all`; names are null without `customer.view`
- `testing/tdd.md`: Given/When/Then names, one test per acceptance line
