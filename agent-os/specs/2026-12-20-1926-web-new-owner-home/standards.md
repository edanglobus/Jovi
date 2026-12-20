# Standards for B286

- `web/app.md`: thin page, logic in plain `.ts` and a hook, feature behind `index.ts`, `t()`, tokens only, the API decides
- `global/encapsulation.md`: dashboard never imports shell or new-job; the opener moves down to `features/ui`
- `global/reuse.md`: `EmptyState`, `Button`, `firstBusinessWith`, `searchJobs` from `@jovi/shared`
- `global/constants-and-text.md`: words in `src/i18n/en.ts`
- `security/permissions.md`: `job.create` from the token is display only; the API checks every call
- `testing/*`: Given/When/Then names, rule tested plain, panel in node, the drawer opening in a DOM test
